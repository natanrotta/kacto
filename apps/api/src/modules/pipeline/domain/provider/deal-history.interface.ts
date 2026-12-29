import type { NewAccountEvent } from "@modules/activity/domain/entity/account-event.entity";

/** A deal's write and the events that tell it: one transaction. */
export interface DealDependencies {
  agentId?: string;
  tags?: boolean;
  contactTags?: boolean;
  fields?: boolean;
  contactFields?: boolean;
  profile?: boolean;
  fieldIds?: string[];
  templates?: string[];
}
export interface DealRevision {
  authority?: string | null;
  owner: string | null;
  routing: number;
  stage: string;
  status: string;
  contact: string;
  facts: string;
  dependencies: DealDependencies;
}
export interface IDealHistory {
  revision(
    accountId: string,
    id: string,
    dependencies: DealDependencies,
    lock: boolean,
  ): Promise<DealRevision | null>;

  /** What `run` writes through the repositories of this module, and records
   *  here, is saved together or not at all. No network call inside. */
  atomic<T>(run: () => Promise<T>): Promise<T>;
  /** Only inside `atomic`. */
  record(events: NewAccountEvent | NewAccountEvent[]): Promise<void>;
}
