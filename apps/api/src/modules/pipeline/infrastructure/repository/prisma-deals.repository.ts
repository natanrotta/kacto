import { timeline } from "./deal-timeline";
import { board } from "./deal-board";
import { injectable } from "tsyringe";
import type { IDealsRepository } from "@modules/pipeline/domain/repository/deals-repository.interface";
import {
  findById,
  findCard,
  listByContact,
  listOpenByAgent,
  listColumn,
} from "./deal-queries";
import {
  assign,
  claimFree,
  releaseAgentDeals,
  countDealsByAgent,
} from "./deal-assignment";
import { report } from "./deal-reports";
import {
  create,
  importMany,
  changeStatus,
  move,
  update,
  changeTag,
  setTags,
  deleteDeal,
} from "./deal-writes";
@injectable()
export class PrismaDealsRepository implements IDealsRepository {
  readonly timeline = timeline;
  readonly findById = findById;
  readonly findCard = findCard;
  readonly listByContact = listByContact;
  readonly listOpenByAgent = listOpenByAgent;
  readonly listColumn = listColumn;

  readonly board = board;
  readonly create = create;
  readonly importMany = importMany;
  readonly changeStatus = changeStatus;
  readonly move = move;
  readonly update = update;
  readonly changeTag = changeTag;
  readonly setTags = setTags;

  readonly delete = deleteDeal;
  readonly assign = assign;
  readonly claimFree = claimFree;
  readonly releaseAgentDeals = releaseAgentDeals;
  readonly countDealsByAgent = countDealsByAgent;
  readonly report = report;
}
