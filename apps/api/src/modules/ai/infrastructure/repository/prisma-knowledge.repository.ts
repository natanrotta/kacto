import { PAGE_SIZE } from "@pingo/shared-types";
import { likeLiteral } from "@shared/util/search-terms";
import { createHash } from "node:crypto";
import { injectable } from "tsyringe";
import type {
  KnowledgeFailure,
  KnowledgeFile,
  KnowledgeReference,
} from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { knowledge_file } from "@generated/prisma/client";
import type {
  IKnowledgeRepository,
  IAiUsageRepository,
  FileKey,
  FileClaim,
  Original,
  EmbeddedChunk,
} from "../../domain/repository/knowledge-repository.interface";

const hash = (data: Buffer | string) =>
  createHash("sha256").update(data).digest("hex");
const scope = ({ accountId, id }: FileKey) => ({
  account_id: accountId,
  id,
  deleted_at: null,
});
const owner = (claim: FileClaim) => ({
  ...scope(claim),
  status: "processing" as const,
  revision: claim.revision,
  attempts: claim.attempts,
});
const available = () => ({
  deleted_at: null,
  OR: [
    { status: "pending" as const },
    {
      status: "processing" as const,
      updated_at: { lt: new Date(Date.now() - 5 * 60_000) },
    },
  ],
});
const meta = {
  id: true,
  name: true,
  size: true,
  status: true,
  failure: true,
  chunks: true,
  updated_at: true,
} as const;
function summary(row: Pick<knowledge_file, keyof typeof meta>): KnowledgeFile {
  const { updated_at, failure, ...file } = row;
  return {
    ...file,
    failure: failure as KnowledgeFailure | null,
    updatedAt: updated_at.toISOString(),
  };
}

@injectable()
export class PrismaKnowledgeRepository implements IKnowledgeRepository {
  async list(
    accountId: string,
    page = 1,
    search?: string,
    limit: number = PAGE_SIZE,
  ) {
    const where = {
      account_id: accountId,
      deleted_at: null,
      ...(search
        ? {
            name: {
              contains: likeLiteral(search),
              mode: "insensitive" as const,
            },
          }
        : {}),
    };
    const [rows, total] = await prisma
      .$transaction([
        prisma.knowledge_file.findMany({
          where,
          select: meta,
          orderBy: [{ created_at: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.knowledge_file.count({ where }),
      ])
      .catch(mapError);
    return {
      data: rows.map(summary),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async hasVectors(accountId: string, model: string) {
    const hit = await prisma.document_chunk
      .findFirst({
        where: {
          account_id: accountId,
          model,
          file: { status: "ready", deleted_at: null },
        },
        select: { file_id: true },
      })
      .catch(mapError);
    return !!hit;
  }

  async hybrid(
    accountId: string,
    query: string,
    model: string,
    vector: number[],
  ) {
    const embedding = JSON.stringify(vector);
    // Read both rankings in one snapshot after the network call. A passage
    // cannot be combined with an older revision of the same document.
    const [terms, similar] = await prisma
      .$transaction(
        [
          this.matchText(accountId, query),
          prisma.$queryRaw<KnowledgeReference[]>`
        SELECT c.file_id AS "fileId", f.name, c.chunk_index + 1 AS passage, c.content AS excerpt
        FROM document_chunk c
        JOIN knowledge_file f ON (f.account_id, f.id) = (c.account_id, c.file_id)
        WHERE c.account_id = ${accountId} AND f.deleted_at IS NULL AND f.status = 'ready'
          AND c.model = ${model} AND c.embedding IS NOT NULL
          AND (c.embedding <=> ${embedding}::vector) < 0.75
        ORDER BY c.embedding <=> ${embedding}::vector, c.file_id, c.chunk_index
        LIMIT 3`,
        ],
        { isolationLevel: "RepeatableRead" },
      )
      .catch(mapError);

    // Reciprocal rank fusion rewards matches in both lists. Keep the full
    // passage for semantic hits and allow text-only documents to compete.
    const hits = new Map<string, { ref: KnowledgeReference; score: number }>();
    for (const ranking of [similar, terms]) {
      ranking.forEach((ref, index) => {
        const id = ref.fileId + ":" + ref.passage;
        const hit = hits.get(id) ?? { ref, score: 0 };
        hit.score += 1 / (61 + index);
        hits.set(id, hit);
      });
    }
    return [...hits.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((hit) => hit.ref);
  }

  async search(accountId: string, query: string) {
    return this.matchText(accountId, query).catch(mapError);
  }

  private matchText(accountId: string, query: string) {
    // Treat punctuation as text. Only PostgreSQL-normalized words participate
    // in the OR query. Rank within this account before preparing excerpts.
    return prisma.$queryRaw<KnowledgeReference[]>`
      WITH terms AS (
        SELECT string_agg(quote_literal(word), ' | ')::tsquery AS q
        FROM unnest(tsvector_to_array(to_tsvector('portuguese', ${query}))) AS word
      ), matches AS (
        SELECT c.file_id, f.name, c.chunk_index, c.content, terms.q
        FROM document_chunk c
        JOIN knowledge_file f ON (f.account_id,f.id) = (c.account_id,c.file_id)
        CROSS JOIN terms
        WHERE c.account_id = ${accountId} AND f.deleted_at IS NULL
          AND f.status IN ('ready','text_only')
          AND to_tsvector('portuguese', c.content) @@ terms.q
        ORDER BY ts_rank_cd(to_tsvector('portuguese', c.content), terms.q) DESC,
          c.file_id, c.chunk_index
        LIMIT 3
      )
      SELECT file_id AS "fileId",name,chunk_index + 1 AS passage,
        CASE WHEN length(content) <= 600 THEN content
          ELSE ts_headline('portuguese',content,q,
            'MaxWords=85, MinWords=30, StartSel="", StopSel=""')
        END AS excerpt
      FROM matches`;
  }

  async read(key: FileKey) {
    const row = await prisma.knowledge_file
      .findFirst({
        where: scope(key),
        select: { name: true, original: true },
      })
      .catch(mapError);
    return row?.original
      ? { name: row.name, bytes: Buffer.from(row.original) }
      : null;
  }

  async save(accountId: string, file: Original, id?: string) {
    const data = {
      name: file.name,
      size: file.bytes.length,
      digest: hash(file.bytes),
      original: new Uint8Array(file.bytes),
    };
    if (!id)
      return summary(
        await prisma.knowledge_file
          .create({
            data: { ...data, account_id: accountId },
            select: meta,
          })
          .catch(mapError),
      );

    return prisma
      .$transaction(async (tx) => {
        const where = scope({ accountId, id });
        // Serialize replacements and publication on the same parent row.
        const [current] = await tx.$queryRaw<
          { digest: string; status: string }[]
        >`
        SELECT digest,status FROM knowledge_file
        WHERE account_id=${accountId} AND id=${id} AND deleted_at IS NULL FOR UPDATE`;
        if (!current) return null;
        const unchanged =
          current.digest === data.digest && current.status === "ready";
        const row = await tx.knowledge_file.update({
          where,
          select: meta,
          data: unchanged
            ? { name: file.name }
            : {
                ...data,
                revision: { increment: 1 },
                status: "pending",
                failure: null,
                chunks: 0,
                attempts: 0,
              },
        });
        if (!unchanged)
          await tx.document_chunk.deleteMany({
            where: { account_id: accountId, file_id: id },
          });
        return summary(row);
      })
      .catch(mapError);
  }

  async remove(key: FileKey) {
    return prisma
      .$transaction(async (tx) => {
        const { count } = await tx.knowledge_file.updateMany({
          where: scope(key),
          data: {
            deleted_at: new Date(),
            original: null,
            name: "",
            digest: "",
            chunks: 0,
          },
        });
        if (count)
          await tx.document_chunk.deleteMany({
            where: { account_id: key.accountId, file_id: key.id },
          });
        return count > 0;
      })
      .catch(mapError);
  }

  async retry(key: FileKey) {
    const { count } = await prisma.knowledge_file
      .updateMany({
        where: { ...scope(key), status: { in: ["failed", "text_only"] } },
        data: {
          status: "pending",
          failure: null,
          attempts: 0,
          revision: { increment: 1 },
        },
      })
      .catch(mapError);
    return count > 0;
  }

  // System sweep only. Never return file contents across accounts.
  async pendingInternal() {
    const rows = await prisma.knowledge_file
      .findMany({
        where: available(),
        select: { id: true, account_id: true },
        orderBy: { updated_at: "asc" },
        take: 100,
      })
      .catch(mapError);
    return rows.map(({ id, account_id }) => ({ id, accountId: account_id }));
  }

  async claim(key: FileKey) {
    const [row] = await prisma.knowledge_file
      .updateManyAndReturn({
        where: { ...scope(key), ...available() },
        data: { status: "processing", attempts: { increment: 1 } },
        select: { name: true, original: true, revision: true, attempts: true },
      })
      .catch(mapError);
    if (!row?.original) return null;
    return {
      ...key,
      name: row.name,
      bytes: Buffer.from(row.original),
      revision: row.revision,
      attempts: row.attempts,
    };
  }

  // Stop before sending another batch if this version was removed or replaced.
  async renew(claim: FileClaim) {
    const { count } = await prisma.knowledge_file
      .updateMany({
        where: owner(claim),
        data: { updated_at: new Date() },
      })
      .catch(mapError);
    return count > 0;
  }

  async fail(claim: FileClaim, failure: KnowledgeFailure) {
    await prisma.knowledge_file
      .updateMany({
        where: owner(claim),
        data: { status: "failed", failure },
      })
      .catch(mapError);
  }

  async publish(
    claim: FileClaim,
    chunks: EmbeddedChunk[],
    model: string | null,
  ) {
    await prisma
      .$transaction(
        async (tx) => {
          const { count } = await tx.knowledge_file.updateMany({
            where: owner(claim),
            data: {
              status: model ? "ready" : "text_only",
              chunks: chunks.length,
            },
          });
          // A replacement, deletion or newer lease wins over a late result.
          if (!count) return;
          await tx.document_chunk.deleteMany({
            where: { account_id: claim.accountId, file_id: claim.id },
          });
          const rows = chunks.map(({ content, vector }, index) => ({
            content,
            hash: hash(content),
            idx: index,
            embedding: vector ? JSON.stringify(vector) : null,
          }));
          await tx.$executeRaw`
        INSERT INTO document_chunk(account_id,file_id,chunk_index,content,content_hash,model,embedding)
        SELECT ${claim.accountId},${claim.id},idx,content,hash,${model},embedding::vector
        FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
        AS parts(idx int,content text,hash text,embedding text)`;
        },
        { timeout: 15000 },
      )
      .catch(mapError);
  }
}

function mapError(error: unknown): never {
  throw mapPrismaError(error);
}

@injectable()
export class PrismaAiUsageRepository implements IAiUsageRepository {
  async record(accountId: string, model: string, tokens: number) {
    await prisma.ai_usage
      .create({ data: { account_id: accountId, model, input_tokens: tokens } })
      .catch(mapError);
  }
}
