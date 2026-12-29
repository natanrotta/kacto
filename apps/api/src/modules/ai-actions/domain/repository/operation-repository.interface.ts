import type {
  AccountEventType,
  OperationConfig,
  OperationOption,
  OperationTrace,
  PlatformFeature,
} from "@kacto/shared-types";
export interface OperationAccess {
  accountId: string;
  userId?: string;
  tokenId?: string;
  features: PlatformFeature[];
}

type Choice = { id: string; name: string };
export type OperationOptions = {
  agentId: Choice[];
  authorAgentId: Choice[];
  transferFrom: Choice[];
  deviceId: (Choice & { type: string })[];
  pipelineId: Choice[];
  stageId: (Choice & { pipelineId: string })[];
  fromStageId: (Choice & { pipelineId: string })[];
  campaignId: Choice[];
  webhookId: Choice[];
  tokens: Choice[];
};
export interface OperationReader {
  current(
    accountId: string,
    target?: number,
  ): Promise<{ config: OperationConfig; managerTokenId: string | null }>;
  activeManager(accountId: string, tokenId: string): Promise<boolean>;
}
export interface LockedOperation extends OperationReader {
  append(
    accountId: string,
    config: OperationConfig,
    managerTokenId: string | null,
    changedBy: string,
  ): Promise<void>;
  resolve(
    accountId: string,
    config: OperationConfig,
    eventId: string,
    agentId: string,
    readable: readonly AccountEventType[],
    channels: string[],
    by: string,
  ): Promise<{ eventId: string; agentId: string }>;
}
export type OperationSelection =
  | { legacy: true; take: number }
  | { ids: Partial<Record<OperationOption, string[]>> }
  | {
      field: OperationOption;
      take: number;
      after?: string;
      search?: string | undefined;
      pipelineId?: string | undefined;
      excludeId?: string | undefined;
    };
export interface IOperationRepository extends OperationReader {
  options(
    access: OperationAccess,
    selection: OperationSelection,
  ): Promise<OperationOptions>;
  traces(
    accountId: string,
    events: readonly string[],
    channels: string[],
    cursor?: string,
    filter?: { eventId?: string; workId?: string },
  ): Promise<OperationTrace[]>;
  versions(accountId: string): Promise<number[]>;
  locked<T>(
    accountId: string,
    mode: "share" | "update",
    run: (tx: LockedOperation) => Promise<T>,
  ): Promise<T>;
}
