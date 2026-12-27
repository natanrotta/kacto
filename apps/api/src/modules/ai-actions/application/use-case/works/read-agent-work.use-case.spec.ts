import { mockAgentWorksRepository } from "@modules/ai-actions/test/mock-agent-works.repository";
import { ErrorCodes } from "@shared/error/error-codes";
import { ReadAgentWorkUseCase } from "./read-agent-work.use-case";

it("scopes both work histories and pages over ties by id", async () => {
  const works = mockAgentWorksRepository();
  const sut = new ReadAgentWorkUseCase(works, {
    list: vi.fn(),
    findByIds: vi.fn(),
    lastSeq: vi.fn(),
    listUnnumbered: vi.fn(),
    purgeMessages: vi.fn(),
  });
  const query = {
    accountId: "a",
    agentId: "agent",
    workId: "w",
    limit: 1,
    modules: ["AI_ACTIONS"] as const,
  };
  const createdAt = new Date(1234).toISOString();
  const row = { id: "x", title: "abc", status: "executed" as const, createdAt };
  works.executions.mockResolvedValueOnce([row, { ...row, id: "y" }]);
  expect(await sut.executions(query)).toEqual({
    items: [row],
    nextCursor: "1234_x",
  });
  expect(works.executions).toHaveBeenCalledWith(
    query,
    "w",
    2,
    undefined,
    query.modules,
  );
  await expect(
    sut.attempts({ ...query, cursor: "1234_x" }),
  ).rejects.toMatchObject({ code: ErrorCodes.AGENT_WORK_NOT_FOUND });
  expect(works.attempts).toHaveBeenCalledWith(
    expect.objectContaining(query),
    "w",
    2,
    { id: "x", at: new Date(1234) },
    query.modules,
  );
});
