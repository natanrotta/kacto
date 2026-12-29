import type {
  NavigationRow,
  NavigationWindow,
} from "../domain/repository/pipeline-groups-repository.interface";
import type { InMemoryPipelinesRepository } from "./in-memory-pipelines.repository";
import { cursorScope } from "@shared/util/page-cursor";
import { randomUUID } from "node:crypto";
import {
  PipelineGroup,
  type PipelineGroupProps,
} from "@modules/pipeline/domain/entity/pipeline-group.entity";
import {
  type CreatePipelineGroupData,
  DEFAULT_PIPELINE_GROUP,
  type IPipelineGroupsRepository,
} from "@modules/pipeline/domain/repository/pipeline-groups-repository.interface";
import { pipelineGroupNameTaken } from "@modules/pipeline/domain/value-object/pipeline-errors";

/** In-memory groups for specs, with the name unique per account whatever its
 *  case. */
export class InMemoryPipelineGroupsRepository implements IPipelineGroupsRepository {
  readonly rows = new Map<string, PipelineGroupProps>();

  private ofAccount(accountId: string): PipelineGroupProps[] {
    return [...this.rows.values()]
      .filter((row) => row.accountId === accountId)
      .sort(
        (a, b) =>
          Number(b.isDefault) - Number(a.isDefault) || a.position - b.position,
      );
  }

  async list(accountId: string): Promise<PipelineGroup[]> {
    return this.ofAccount(accountId).map((row) => new PipelineGroup(row));
  }

  async findById(accountId: string, id: string): Promise<PipelineGroup | null> {
    const row = this.rows.get(id);
    return row?.accountId === accountId ? new PipelineGroup(row) : null;
  }

  /** Pipelines of a deleted group move to the default one here. */
  pipelines?: InMemoryPipelinesRepository;

  async navigation(
    accountId: string,
    { take, after, search }: NavigationWindow,
  ) {
    const groups = await this.list(accountId);
    const summaries = (await this.pipelines?.listSummaries(accountId)) ?? [];
    const rows: NavigationRow[] = [];
    for (const item of groups) {
      const group = item.toJSON();
      const own = summaries.filter((s) => s.pipeline.groupId === group.id);
      if (!own.length) rows.push({ group, pipeline: null });
      for (const { pipeline, dealCount, stageCount } of own)
        rows.push({
          group,
          pipeline: { ...pipeline.toJSON(), dealCount, stageCount },
        });
    }
    if (search) {
      const term = search.toLowerCase();
      for (let i = rows.length - 1; i >= 0; i--) {
        const row = rows[i]!;
        if (
          !row.group.name.toLowerCase().includes(term) &&
          !row.pipeline?.name.toLowerCase().includes(term)
        )
          rows.splice(i, 1);
      }
    }
    const start = after
      ? rows.findIndex(
          (r) =>
            r.group.id === after.groupId &&
            (r.pipeline?.id ?? null) === after.pipelineId,
        ) + 1
      : 0;
    return {
      revision: cursorScope(
        "navigation",
        rows.map((r) => [
          r.group.id,
          r.group.position,
          r.pipeline?.id,
          r.pipeline?.position,
        ]),
      ),
      rows: rows.slice(start, start + take),
    };
  }

  async ensureDefault(accountId: string): Promise<PipelineGroup> {
    const found = this.ofAccount(accountId).find((row) => row.isDefault);
    if (found) return new PipelineGroup(found);
    const now = new Date();
    const props: PipelineGroupProps = {
      id: randomUUID(),
      accountId,
      ...DEFAULT_PIPELINE_GROUP,
      isDefault: true,
      position: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(props.id, props);
    return new PipelineGroup(props);
  }

  async create(
    accountId: string,
    data: CreatePipelineGroupData,
  ): Promise<PipelineGroup> {
    const groups = this.ofAccount(accountId);
    if (
      groups.some((row) => row.name.toLowerCase() === data.name.toLowerCase())
    ) {
      throw pipelineGroupNameTaken();
    }
    const now = new Date();
    const props: PipelineGroupProps = {
      id: randomUUID(),
      accountId,
      ...data,
      isDefault: false,
      position: Math.max(-1, ...groups.map((row) => row.position)) + 1,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(props.id, props);
    return new PipelineGroup(props);
  }

  async update(
    accountId: string,
    id: string,
    changes: Partial<CreatePipelineGroupData>,
  ): Promise<PipelineGroup | null> {
    const row = this.rows.get(id);
    if (row?.accountId !== accountId) return null;
    const name = changes.name?.toLowerCase();
    if (
      name !== undefined &&
      this.ofAccount(accountId).some(
        (other) => other.id !== id && other.name.toLowerCase() === name,
      )
    ) {
      throw pipelineGroupNameTaken();
    }
    const saved = { ...row, ...changes, updatedAt: new Date() };
    this.rows.set(id, saved);
    return new PipelineGroup(saved);
  }

  async delete(
    accountId: string,
    id: string,
    defaultGroupId: string,
  ): Promise<boolean> {
    const row = this.rows.get(id);
    if (
      row?.accountId !== accountId ||
      row.isDefault ||
      id === defaultGroupId
    ) {
      return false;
    }
    const pipelines = [...(this.pipelines?.rows.values() ?? [])].filter(
      (pipeline) => pipeline.accountId === accountId,
    );
    let next =
      Math.max(
        -1,
        ...pipelines
          .filter((pipeline) => pipeline.groupId === defaultGroupId)
          .map((pipeline) => pipeline.position),
      ) + 1;
    for (const pipeline of pipelines
      .filter((pipeline) => pipeline.groupId === id)
      .sort((a, b) => a.position - b.position)) {
      pipeline.groupId = defaultGroupId;
      pipeline.position = next++;
    }
    return this.rows.delete(id);
  }
}
