import { CATALOG_BATCH } from "@shared/util/catalog-batch";
import { randomUUID } from "node:crypto";
import {
  Pipeline,
  type PipelineProps,
} from "@modules/pipeline/domain/entity/pipeline.entity";
import {
  PipelineStage,
  type PipelineStageProps,
} from "@modules/pipeline/domain/entity/pipeline-stage.entity";
import type {
  CreatePipelineData,
  UpdatePipelineData,
  MiddleStages,
  IPipelinesRepository,
} from "@modules/pipeline/domain/repository/pipelines-repository.interface";
import { pipelineNameTaken } from "@modules/pipeline/domain/value-object/pipeline-errors";
import type { InMemoryDealsRepository } from "./in-memory-deals.repository";
import type { InMemoryPipelineStagesRepository } from "./in-memory-pipeline-stages.repository";

/** In-memory pipelines for specs: the name unique per account whatever its
 *  case, and the initial stages written to `stages`. */
export class InMemoryPipelinesRepository implements IPipelinesRepository {
  readonly rows = new Map<string, PipelineProps>();

  constructor(
    private readonly stages: InMemoryPipelineStagesRepository,
    private readonly deals?: InMemoryDealsRepository,
  ) {}

  private assertNameFree(accountId: string, name: string, id?: string): void {
    const taken = [...this.rows.values()].some(
      (row) =>
        row.accountId === accountId &&
        row.id !== id &&
        row.name.toLowerCase() === name.toLowerCase(),
    );
    if (taken) throw pipelineNameTaken();
  }

  private nextPosition(accountId: string, groupId: string): number {
    const inGroup = [...this.rows.values()].filter(
      (row) => row.accountId === accountId && row.groupId === groupId,
    );
    return Math.max(-1, ...inGroup.map((row) => row.position)) + 1;
  }

  async listNames(
    accountId: string,
    after?: string,
  ): Promise<{ id: string; name: string }[]> {
    return [...this.rows.values()]
      .filter((row) => row.accountId === accountId)
      .filter((row) => !after || row.id > after)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .slice(0, CATALOG_BATCH)
      .map(({ id, name }) => ({ id, name }));
  }

  async countOwned(accountId: string, ids: string[]) {
    return [...new Set(ids)].filter(
      (id) => this.rows.get(id)?.accountId === accountId,
    ).length;
  }

  async reportPipelines(accountId: string, take: number) {
    const rows = [...this.rows.values()]
      .filter((row) => row.accountId === accountId)
      .sort(
        (a, b) =>
          a.position - b.position ||
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      );
    return {
      items: rows.slice(0, take).map(({ id, name }) => ({ id, name })),
      total: rows.length,
    };
  }

  async listSummaries(accountId: string) {
    return [...this.rows.values()]
      .filter((row) => row.accountId === accountId)
      .sort((a, b) => a.position - b.position)
      .map((row) => ({
        pipeline: new Pipeline(row),
        dealCount: [...(this.deals?.rows.values() ?? [])].filter(
          (deal) => deal.pipelineId === row.id,
        ).length,
        stageCount: [...this.stages.rows.values()].filter(
          (stage) => stage.pipelineId === row.id,
        ).length,
      }));
  }

  async update(
    accountId: string,
    id: string,
    changes: UpdatePipelineData,
  ): Promise<Pipeline | null> {
    const row = this.rows.get(id);
    if (row?.accountId !== accountId) return null;
    if (changes.name !== undefined)
      this.assertNameFree(accountId, changes.name, id);
    const moves =
      changes.groupId !== undefined && changes.groupId !== row.groupId;
    const saved: PipelineProps = {
      ...row,
      ...(changes.cardFields && { cardFields: changes.cardFields }),
      ...(changes.name !== undefined ? { name: changes.name } : {}),
      ...(moves && changes.groupId
        ? {
            groupId: changes.groupId,
            position: this.nextPosition(accountId, changes.groupId),
          }
        : {}),
      updatedAt: new Date(),
    };
    this.rows.set(id, saved);
    return new Pipeline(saved);
  }

  async retirement(accountId: string, id: string) {
    const rows = [...(this.deals?.rows.values() ?? [])].filter(
      (r) => r.pipelineId === id && r.accountId === accountId,
    );
    const open = rows.filter((r) => r.status === "OPEN").length;
    return { open, closed: rows.length - open, revision: JSON.stringify(rows) };
  }
  async delete(accountId: string, id: string): Promise<boolean> {
    if (this.rows.get(id)?.accountId !== accountId) return false;
    for (const [key, stage] of this.stages.rows) {
      if (stage.pipelineId === id) this.stages.rows.delete(key);
    }
    for (const [key, deal] of this.deals?.rows ?? []) {
      if (deal.pipelineId === id) this.deals?.rows.delete(key);
    }
    return this.rows.delete(id);
  }

  async findById(accountId: string, id: string): Promise<Pipeline | null> {
    const row = this.rows.get(id);
    return row?.accountId === accountId ? new Pipeline(row) : null;
  }

  async create(
    accountId: string,
    data: CreatePipelineData,
    middle: MiddleStages = [],
  ): Promise<{ pipeline: Pipeline; stages: PipelineStage[] }> {
    this.assertNameFree(accountId, data.name);
    const now = new Date();
    const props: PipelineProps = {
      id: randomUUID(),
      accountId,
      ...data,
      position: this.nextPosition(accountId, data.groupId),
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(props.id, props);
    const stages = Pipeline.initialStages(middle).map((stage) => {
      const row: PipelineStageProps = {
        id: randomUUID(),
        accountId,
        pipelineId: props.id,
        ...stage,
      };
      this.stages.rows.set(row.id, row);
      return new PipelineStage(row);
    });
    return { pipeline: new Pipeline(props), stages };
  }
}
