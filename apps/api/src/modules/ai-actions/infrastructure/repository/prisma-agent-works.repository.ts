import { injectable } from "tsyringe";
import type { IAgentWorksRepository } from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import { report, teamReport, count } from "./work-reports";
import {
  list,
  findById,
  eventIds,
  eventPage,
  executions,
  attempts,
} from "./work-queries";
import {
  addAnswer,
  state,
  hold,
  send,
  take,
  settle,
  finish,
  resend,
} from "./work-dispatch";
import {
  discard,
  expire,
  discardStale,
  listUnsettled,
  withWork,
} from "./work-maintenance";
export { MAX_TAKES } from "./work-storage";
@injectable()
export class PrismaAgentWorksRepository implements IAgentWorksRepository {
  readonly report = report;
  readonly teamReport = teamReport;

  readonly list = list;
  readonly findById = findById;

  readonly count = count;
  readonly eventIds = eventIds;
  readonly eventPage = eventPage;
  readonly executions = executions;
  readonly attempts = attempts;
  readonly addAnswer = addAnswer;
  readonly state = state;
  readonly hold = hold;

  readonly send = send;
  readonly take = take;
  readonly settle = settle;
  readonly finish = finish;
  readonly resend = resend;
  readonly discard = discard;
  readonly expire = expire;
  readonly discardStale = discardStale;
  readonly listUnsettled = listUnsettled;
  readonly withWork = withWork;
}
