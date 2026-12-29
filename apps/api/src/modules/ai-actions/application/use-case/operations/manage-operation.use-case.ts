import { CATALOG_BATCH } from "@shared/util/catalog-batch";
import type {
  IOperationRepository,
  OperationAccess,
  OperationReader,
} from "@modules/ai-actions/domain/repository/operation-repository.interface";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IAgentsRepository } from "@modules/ai-actions/domain/repository/agents-repository.interface";
import {
  OPERATION_OPTIONS,
  type OperationConfig,
  type OperationOption,
  type OperationView,
  readableEventTypes,
  channelsFor,
  normalizeSeatFeatures,
} from "@pingo/shared-types";
import { BadRequestError, ConflictError, ForbiddenError } from "@shared/error";
import type { OperationCommand } from "../../dto/operation.dto";
import {
  decideOperation,
  ruleOverlaps,
  recipients,
} from "../../../domain/value-object/operation";
import { cursorScope, scopedCursor } from "@shared/util/page-cursor";

function references(config: OperationConfig, token?: string | null) {
  const ids: Partial<Record<OperationOption, string[]>> = {};
  for (const field of OPERATION_OPTIONS) {
    if (field === "tokens") ids.tokens = token ? [token] : [];
    else
      ids[field] = config.rules.flatMap((rule) =>
        rule[field] ? [rule[field]] : [],
      );
  }
  return { ids };
}

async function authorizeOperation(
  db: OperationReader,
  access: OperationAccess,
) {
  const state = await db.current(access.accountId);
  if (access.userId) return state;
  if (
    !access.tokenId ||
    state.managerTokenId !== access.tokenId ||
    !(await db.activeManager(access.accountId, access.tokenId))
  )
    throw new ForbiddenError("Operation manager required");
  return state;
}

@injectable()
export class ManageOperationUseCase {
  constructor(
    @inject(DI_TOKENS.OperationRepository)
    private readonly operations: IOperationRepository,
    @inject(DI_TOKENS.AgentsRepository)
    private readonly agents: IAgentsRepository,
  ) {}
  async legacyEditor(
    access: OperationAccess,
    command: Extract<OperationCommand, { action: "get" }>,
  ) {
    const view = (await this.execute(access, {
      ...command,
      projection: "legacy",
    })) as OperationView;
    const reader = this.operations;
    async function* pages(field: OperationOption) {
      let rows = view.options[field] ?? [];
      while (rows.length) {
        yield rows;
        if (rows.length < CATALOG_BATCH) return;
        const next = await reader.options(access, {
          field,
          take: CATALOG_BATCH,
          after: rows.at(-1)!.id,
        });
        rows = next[field];
      }
    }
    return { view, pages };
  }
  async execute(access: OperationAccess, command: OperationCommand) {
    const { accountId } = access;

    const features = normalizeSeatFeatures(access.features);
    const readable = readableEventTypes(features);
    const channels = channelsFor(features);
    if (command.action === "resolve")
      return this.operations.locked(accountId, "share", async (tx) => {
        return tx.resolve(
          accountId,
          (await authorizeOperation(tx, access)).config,
          command.eventId,
          command.agentId,
          readable,
          channels,
          access.userId ?? access.tokenId!,
        );
      });
    const { config, managerTokenId } = await authorizeOperation(
      this.operations,
      access,
    );
    if (command.action === "choices") {
      const { field, cursor, search, pipelineId, excludeId, limit } =
        command.query;
      const scope = scopedCursor(
        cursorScope(
          "operation-choice",
          accountId,
          field,
          search,
          pipelineId,
          excludeId,
        ),
      );
      const options = await this.operations.options(access, {
        field,
        take: limit + 1,
        search,
        pipelineId,
        excludeId,
        ...(cursor && { after: scope.decode(cursor) }),
      });
      const rows = options[field];
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      return {
        items,
        meta: {
          mode: "cursor" as const,
          limit,
          nextCursor:
            last && rows.length > limit ? scope.encode(last.id) : null,
        },
      };
    }
    if (command.action === "get" && command.projection === "config")
      return { config };
    const traces =
      command.action === "simulate" ||
      (command.action === "get" &&
        command.projection !== "options" &&
        command.includeTraces !== false)
        ? await this.operations.traces(
            accountId,
            readable,
            channels,
            command.action === "get" ? command.cursor : undefined,
            command.action === "get" ? command : undefined,
          )
        : [];
    if (command.action === "get" && command.projection === "history")
      return {
        traces,
        ...(traces.length === 50 && { next: traces[49]!.eventId }),
      };
    if (command.action === "get") {
      const options = await this.operations.options(
        access,
        command.projection === "options"
          ? {
              ids: {
                deviceId: command.reach?.deviceIds ?? [],
                pipelineId: command.reach?.pipelineIds ?? [],
              },
            }
          : command.projection === "legacy"
            ? { legacy: true, take: CATALOG_BATCH }
            : references(config, managerTokenId),
      );
      if (command.projection === "options") return { options };
      const versions = await this.operations.versions(accountId);
      return {
        config,
        versions: [...versions, 0],
        options,
        traces,
        ...(access.userId && { managerTokenId }),
        ...(traces.length === 50 && { next: traces[49]!.eventId }),
      } satisfies OperationView;
    }
    const revision =
      command.action === "rollback"
        ? command.revision
        : command.config.revision;
    if (revision !== config.revision)
      throw new ConflictError("Reload the operation before editing");
    const next =
      command.action === "rollback"
        ? (await this.operations.current(accountId, command.target)).config
        : command.config;
    if (command.action === "rollback" && next.revision !== command.target)
      throw new BadRequestError("Unknown revision");

    const selection = references(
      next,
      command.action === "apply" ? command.managerTokenId : null,
    );
    const simulation = command.action === "simulate";
    // Without a matching rule only a previous recipient can participate.
    // Load the union once, including the agents mentioned by filters.
    const agentIds = simulation
      ? [
          ...new Set([
            ...(selection.ids.agentId ?? []),
            ...(selection.ids.authorAgentId ?? []),
            ...(selection.ids.transferFrom ?? []),
            ...traces.flatMap((trace) => trace.previous),
          ]),
        ]
      : [];
    if (simulation) {
      delete selection.ids.agentId;
      delete selection.ids.authorAgentId;
      delete selection.ids.transferFrom;
    }
    const [options, profiles] = await Promise.all([
      this.operations.options(access, selection),
      agentIds.length ? this.agents.findManyByIds(accountId, agentIds) : [],
    ]);
    const agents = profiles.filter((agent) => !agent.isDeleted);
    if (simulation) {
      const refs = agents.map(({ id, name }) => ({ id, name }));
      options.agentId = refs;
      options.authorAgentId = refs;
      options.transferFrom = refs;
    }
    for (const rule of next.rules) {
      if (
        !readable.includes(rule.event) ||
        (rule.channel && !channels.includes(rule.channel))
      )
        throw new ForbiddenError("Event unavailable");
      for (const key of [
        "agentId",
        "transferFrom",
        "authorAgentId",
        "deviceId",
        "pipelineId",
        "stageId",
        "fromStageId",
        "campaignId",
        "webhookId",
      ] as const) {
        if (rule[key] && !options[key].some((o) => o.id === rule[key]))
          throw new BadRequestError("Unknown " + key);
      }
      if (
        rule.pipelineId &&
        options.stageId.some(
          (s) =>
            [rule.stageId, rule.fromStageId].includes(s.id) &&
            s.pipelineId !== rule.pipelineId,
        )
      )
        throw new BadRequestError("Stage outside pipeline");
    }
    if (command.action === "simulate") {
      const enabled = (rule: (typeof next.rules)[number]) => {
        const agent = agents.find((a) => a.id === rule.agentId);
        if (!agent?.takesWork || !agent.hears[rule.event]) return false;
        return true;
      };
      const overlaps = ruleOverlaps(
        { ...next, rules: next.rules.filter(enabled) },
        options.deviceId,
        options.stageId,
      );
      const warnings = next.rules.flatMap((rule, index) =>
        !enabled(rule)
          ? [{ index, reason: "inactive" }]
          : overlaps.some(
                (o) =>
                  !o.winner && o.a === rule.agentId && o.event === rule.event,
              )
            ? [{ index, reason: "overlap" }]
            : [],
      );
      return {
        overlaps: overlaps.slice(0, 50),
        warnings,
        sample: traces.map((trace) => {
          const available = agents
            .filter(
              (a) =>
                a.takesWork &&
                a.hears[trace.context.event as keyof typeof a.hears],
            )
            .map((a) => a.id);
          const result = decideOperation({ ...trace, available }, next);
          const previous =
            trace.mode === "compare" ? trace.previous : recipients(trace);
          const proposed = recipients(result);
          return {
            previous,
            eventId: trace.eventId,
            event: trace.context.event,
            before: trace.owner,
            after: result.owner,
            reason: result.reason,
            changed:
              previous.length !== proposed.length ||
              previous.some((id) => !proposed.includes(id)) ||
              trace.owner !== result.owner ||
              trace.reason !== result.reason,
          };
        }),
      };
    }
    let manager = managerTokenId;
    if (command.action === "apply" && command.managerTokenId !== undefined) {
      if (!access.userId)
        throw new ForbiddenError("Only an administrator can grant access");
      manager = command.managerTokenId;
      if (manager && !options.tokens.some((t) => t.id === manager))
        throw new BadRequestError("Invalid manager token");
    }
    return this.operations.locked(accountId, "update", async (tx) => {
      if ((await authorizeOperation(tx, access)).config.revision !== revision)
        throw new ConflictError("Concurrent update");

      const updated = { ...next, revision: revision + 1 };
      await tx.append(
        accountId,
        updated,
        manager,
        access.userId ?? access.tokenId!,
      );
      return updated;
    });
  }
}
