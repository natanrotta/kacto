import { legacyJson } from "../controller/operation.controller";
import { randomUUID } from "node:crypto";
import { noTestDatabase } from "@test/database";
import { prisma } from "@core/database/prisma/prisma-client";
import { PrismaOperationRepository } from "./operation.repository";
import { ManageOperationUseCase } from "../../application/use-case/operations/manage-operation.use-case";
import { PrismaAgentsRepository } from "./prisma-agents.repository";
import { operationCommand } from "../../application/dto/operation.dto";

describe.skipIf(noTestDatabase)("Operation choices", () => {
  const accountId = randomUUID(),
    other = randomUUID(),
    userId = randomUUID();
  const agents = Array.from({ length: 22 }, () => randomUUID()).sort();
  const repo = new PrismaOperationRepository();
  const manage = new ManageOperationUseCase(repo, new PrismaAgentsRepository());
  const access = { accountId, userId, features: [] };
  beforeAll(async () => {
    await prisma.account.createMany({
      data: [accountId, other].map((id) => ({ id, name: "Options" })),
    });
    await prisma.agent.createMany({
      data: [...agents, randomUUID()].map((id, index) => ({
        id,
        account_id: index < 22 ? accountId : other,
        key: randomUUID(),
        name: index === 21 ? "Special%" : "Special",
        source: "MCP" as const,
      })),
    });
  });
  afterAll(async () => {
    await prisma.agent.deleteMany({
      where: { account_id: { in: [accountId, other] } },
    });
    await prisma.account.deleteMany({
      where: { id: { in: [accountId, other] } },
    });
  });
  const read = (query: object) =>
    manage.execute(
      access,
      operationCommand.parse({
        action: "choices",
        query: { field: "agentId", ...query },
      }),
    ) as Promise<import("@pingo/shared-types").OperationChoicePage>;
  it("keeps old editors populated without expanding the current view", async () => {
    const command = { action: "get" as const, includeTraces: false };
    const legacy = await manage.legacyEditor(access, command);
    let content = "";
    for await (const piece of legacyJson(legacy)) content += piece;
    const result = JSON.parse(content);
    expect(
      result.data.options.agentId.map((row: { id: string }) => row.id),
    ).toEqual(agents);
    expect(result.data.options.transferFrom).toEqual(
      result.data.options.agentId,
    );
    expect(await manage.execute(access, command)).toMatchObject({
      options: { agentId: [] },
    });
  });

  it("resolves selections beyond the first page and continues after deletion", async () => {
    const first = await read({});
    expect(first.items.map((row) => row.id)).toEqual(agents.slice(0, 20));
    const cursor = first.meta.nextCursor!;
    await prisma.agent.delete({ where: { id: agents[19]! } });
    const rest = await read({ cursor });
    expect(rest.items.map((row) => row.id)).toEqual(agents.slice(20));
    expect(rest.meta.nextCursor).toBeNull();
    const selected = await repo.options(access, {
      ids: { transferFrom: [agents[21]!] },
    });
    expect(selected.transferFrom).toEqual([rest.items[1]]);
    expect((await read({ search: "%" })).items).toEqual([rest.items[1]]);
    await expect(read({ field: "transferFrom", cursor })).rejects.toMatchObject(
      { statusCode: 400 },
    );
    await expect(read({ cursor, search: "Special" })).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
