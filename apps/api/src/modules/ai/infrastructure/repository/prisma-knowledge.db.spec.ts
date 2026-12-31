import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase } from "@test/database";
import { EmbeddingService } from "../../application/service/embedding.service";
import { ProcessFileUseCase } from "../../application/use-case/process-file.use-case";
import { file } from "../../test/files";
import { DocumentTextProvider } from "../provider/document-text.provider";
import {
  PrismaAiUsageRepository,
  PrismaKnowledgeRepository,
} from "./prisma-knowledge.repository";

describe.skipIf(noTestDatabase)("account knowledge in pgvector", () => {
  const files = new PrismaKnowledgeRepository();
  const vector = Array<number>(1536).fill(0.25);
  let accountId: string;
  beforeEach(async () => {
    accountId = (
      await prisma.account.create({ data: { name: "knowledge test" } })
    ).id;
  });
  afterEach(async () => {
    await prisma.account.delete({ where: { id: accountId } });
  });
  const count = () =>
    prisma.document_chunk.count({ where: { account_id: accountId } });

  it("filters the account's original names before counting and paging, treating wildcards literally", async () => {
    const guide = await files.save(accountId, {
      ...file,
      name: "Guia_50%.txt",
    });
    await files.save(accountId, { ...file, name: "GuiaX500.txt" });
    expect(await files.list(accountId, 1, "GUIA_50%")).toMatchObject({
      data: [{ id: guide!.id }],
      meta: { total: 1, totalPages: 1 },
    });
    expect((await files.list(randomUUID(), 1, "Guia")).meta.total).toBe(0);
    await files.remove({ accountId, id: guide!.id });
    expect((await files.list(accountId, 1, "Guia_")).meta.total).toBe(0);
  });

  it("stores actual vectors and usage, scopes every action and purges replaced and deleted data", async () => {
    const saved = await files.save(accountId, file);
    if (!saved) throw new Error("missing file");
    const key = { accountId, id: saved.id };
    const foreign = { accountId: randomUUID(), id: key.id };
    expect((await files.list(foreign.accountId)).data).toEqual([]);
    expect(await files.read(foreign)).toBeNull();
    expect(await files.remove(foreign)).toBe(false);
    expect(await files.save(foreign.accountId, file, key.id)).toBeNull();
    expect(await files.claim(foreign)).toBeNull();
    expect(await files.read(key)).toEqual({
      name: file.name,
      bytes: file.bytes,
    });
    const provider = {
      configured: true,
      model: "fixture",
      embed: vi.fn().mockResolvedValue({ tokens: 4, vectors: [vector] }),
    };
    const worker = new ProcessFileUseCase(
      files,
      new DocumentTextProvider(),
      new EmbeddingService(provider, new PrismaAiUsageRepository()),
    );
    await Promise.all([worker.execute(key), worker.execute(key)]);
    expect(provider.embed).toHaveBeenCalledOnce();
    expect((await files.list(accountId)).data).toMatchObject([
      { status: "ready", chunks: 1 },
    ]);
    expect(
      await prisma.$queryRaw`SELECT content,vector_dims(embedding) AS dims,embedding <=> ${JSON.stringify(vector)}::vector AS distance FROM document_chunk WHERE account_id=${accountId} AND file_id=${key.id}`,
    ).toEqual([{ content: "Informações", dims: 1536, distance: 0 }]);
    expect(
      await prisma.ai_usage.findMany({ where: { account_id: accountId } }),
    ).toMatchObject([{ model: "fixture", input_tokens: 4 }]);
    expect(await files.search(accountId, "Informações")).toMatchObject([
      { fileId: key.id, passage: 1, excerpt: "Informações" },
    ]);
    expect(await files.search(foreign.accountId, "Informações")).toEqual([]);
    expect(await files.search(accountId, "unrelated")).toEqual([]);
    expect(provider.embed).toHaveBeenCalledOnce();
    expect(await files.save(accountId, file, key.id)).toMatchObject({
      status: "ready",
    });
    expect(await count()).toBe(1);
    await files.save(
      accountId,
      { ...file, bytes: Buffer.from("updated") },
      key.id,
    );
    expect(await count()).toBe(0);
    await worker.execute(key);
    expect(await count()).toBe(1);
    await files.remove(key);
    expect(await files.read(key)).toBeNull();
    expect((await files.list(accountId)).data).toEqual([]);
    expect(await count()).toBe(0);
    expect(
      await prisma.knowledge_file.findUnique({
        where: { account_id: accountId, id: key.id },
      }),
    ).toMatchObject({
      original: expect.any(Uint8Array),
      deleted_at: expect.any(Date),
    });
  });

  it("combines same-account lexical and vector results once and ignores removed or incompatible vectors", async () => {
    const saved = await files.save(accountId, file);
    const key = { accountId, id: saved!.id };
    const claim = await files.claim(key);
    if (!claim) throw new Error("missing claim");
    await files.publish(
      claim,
      [
        { content: "Preço de entrega", vector },
        { content: "Transporte", vector },
        { content: "Distante", vector: vector.map((n) => -n) },
      ],
      "fixture",
    );
    const local = await files.save(accountId, { ...file, name: "local.txt" });
    const localClaim = await files.claim({ accountId, id: local!.id });
    if (!localClaim) throw new Error("missing local claim");
    await files.publish(localClaim, [{ content: "Preço", vector: null }], null);
    const foreign = randomUUID();
    expect(await files.hasVectors(accountId, "fixture")).toBe(true);
    expect(await files.hasVectors(foreign, "fixture")).toBe(false);
    expect(await files.hasVectors(accountId, "other")).toBe(false);
    expect(await files.hybrid(foreign, "Preço", "fixture", vector)).toEqual([]);
    const hits = await files.hybrid(accountId, "Preço", "fixture", vector);
    expect(hits).toHaveLength(3);
    expect(hits[0]).toMatchObject({ fileId: key.id, passage: 1 });
    expect(hits.map((hit) => hit.excerpt)).toEqual(
      expect.arrayContaining(["Preço", "Transporte"]),
    );
    expect(await files.hybrid(accountId, "unrelated", "other", vector)).toEqual(
      [],
    );
    await files.remove(key);
    expect(await files.hasVectors(accountId, "fixture")).toBe(false);
    expect(
      await files.hybrid(accountId, "unrelated", "fixture", vector),
    ).toEqual([]);
  });

  it("serves a local passage only to the owning account, then replaces it with one vector on retry", async () => {
    const saved = await files.save(accountId, file);
    if (!saved) throw new Error("missing file");
    const key = { accountId, id: saved.id };
    const first = await files.claim(key);
    if (!first) throw new Error("missing claim");
    await files.publish(
      first,
      [{ content: "Atendimento aos sábados até as 14h.", vector: null }],
      null,
    );
    expect(
      await files.search(accountId, "Qual é o horário de atendimento?"),
    ).toMatchObject([{ fileId: key.id, passage: 1 }]);
    expect(await files.search(randomUUID(), "atendimento")).toEqual([]);
    expect(await files.retry(key)).toBe(true);
    expect(await files.search(accountId, "atendimento")).toEqual([]);
    const next = await files.claim(key);
    if (!next) throw new Error("missing claim");
    expect(await files.renew(first)).toBe(false);
    await files.publish(next, [{ content: "Atendimento", vector }], "fixture");
    expect(await files.search(accountId, "atendimento")).toHaveLength(1);
    expect(await count()).toBe(1);
    await files.remove(key);
    expect(await files.search(accountId, "atendimento")).toEqual([]);
  });

  it("ignores a late publication after both replacement and removal, and retries only failed files", async () => {
    const saved = await files.save(accountId, file);
    if (!saved) throw new Error("missing file");
    const key = { accountId, id: saved.id };
    const first = await files.claim(key);
    if (!first) throw new Error("missing claim");
    await files.save(accountId, { ...file, bytes: Buffer.from("new") }, key.id);
    await files.publish(first, [{ content: "old", vector }], "fixture");
    expect(await count()).toBe(0);
    expect(await files.retry(key)).toBe(false);
    const second = await files.claim(key);
    if (!second) throw new Error("missing claim");
    await files.fail(second, "embedding");
    expect(await files.retry({ ...key, accountId: randomUUID() })).toBe(false);
    expect(await files.retry(key)).toBe(true);
    const third = await files.claim(key);
    if (!third) throw new Error("missing claim");
    await files.remove(key);
    await files.publish(third, [{ content: "new", vector }], "fixture");
    expect(await count()).toBe(0);
  });
});
