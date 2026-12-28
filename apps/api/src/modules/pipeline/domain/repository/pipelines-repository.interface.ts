import type { TagColor } from "@pingo/shared-types";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import type { Pipeline } from "../entity/pipeline.entity";
import type { PipelineStage } from "../entity/pipeline-stage.entity";

export interface CreatePipelineData {
  groupId: string;
  name: string;
}

/** The stages between Base and Concluído, in order. */
export type MiddleStages = { name: string; color: TagColor }[];

/** A pipeline in the selector. */
export interface PipelineSummary {
  pipeline: Pipeline;
  dealCount: number;
  stageCount: number;
}

/** A name is one pipeline's per account, whatever its case (409
 *  `PIPELINE_NAME_TAKEN`). The group is the caller's to check is the
 *  account's. */
export interface IPipelinesRepository {
  findById(accountId: string, id: string): Promise<Pipeline | null>;
  /** The name of every pipeline of the account. Joins an ambient
   *  transaction. */
  listNames(accountId: string): Promise<{ id: string; name: string }[]>;
  /** Every pipeline of the account by position, with its counts. */
  listSummaries(accountId: string): Promise<PipelineSummary[]>;
  /** After the group's last pipeline, born with `Pipeline.initialStages()`,
   *  in one transaction. */
  create(
    accountId: string,
    data: CreatePipelineData,
    middle?: MiddleStages,
  ): Promise<{ pipeline: Pipeline; stages: PipelineStage[] }>;
  /** A pipeline moved to another group goes after its last one. Null when it
   *  is not the account's. */
  update(
    accountId: string,
    id: string,
    changes: Partial<CreatePipelineData>,
  ): Promise<Pipeline | null>;
  /** With its stages and deals, each deal with its event; false when it is
   *  not the account's. */
  delete(accountId: string, id: string, origin: ChangeOrigin): Promise<boolean>;
}
