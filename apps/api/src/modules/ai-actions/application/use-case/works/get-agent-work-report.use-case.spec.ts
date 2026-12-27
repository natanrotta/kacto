import { availableCapacity } from "@test/work-capacity";
import { mockAgentWorksRepository } from "@modules/ai-actions/test/mock-agent-works.repository";
import { GetAgentWorkReportUseCase } from "./get-agent-work-report.use-case";

it("keeps delivered work separate from confirmation and counts every open state", async () => {
  const works = mockAgentWorksRepository();
  const sut = new GetAgentWorkReportUseCase(availableCapacity, works);
  const query = {
    accountId: "a",
    agentId: "agent",
    from: new Date(0),
    to: new Date(1000),
    modules: ["AI_ACTIONS"] as const,
  };
  const empty = {
    total: 0,
    waiting: 0,
    sending: 0,
    delivered: 0,
    done: 0,
    confirmed: 0,
    failed: 0,
    noAnswer: 0,
    discarded: 0,
    oldestOpenAt: null,
    medianConfirmationSeconds: null,
  };
  works.report.mockResolvedValueOnce(empty).mockResolvedValueOnce({
    ...empty,
    total: 5,
    waiting: 1,
    sending: 1,
    delivered: 1,
    done: 2,
    confirmed: 1,
    oldestOpenAt: query.from,
  });
  expect(await sut.execute(query)).toMatchObject({
    confirmationRate: null,
    open: 0,
    oldestOpenAt: null,
  });
  expect(works.report).toHaveBeenCalledWith(query);
  expect(await sut.execute(query)).toMatchObject({
    confirmationRate: 0.2,
    open: 3,
    oldestOpenAt: query.from.toISOString(),
  });
});
