import type { DealCommand } from "@modules/pipeline/application/service/deal-command";

import type { DealRevision } from "@modules/pipeline/domain/provider/deal-history.interface";

import { z } from "zod";
import {
  ContextConditionSchema,
  conditionProperty,
  type ContextCondition,
} from "../dto/mcp-context-tool.dto";
import type { AiActionKind } from "@kacto/shared-types";
import type { Agent } from "@modules/ai-actions/domain/entity/agent.entity";
import {
  workCallOf,
  FindWorkCallUseCase,
  RunAgentActionUseCase,
} from "@modules/ai-actions/application/use-case/actions";
import type { AiAction } from "@modules/ai-actions/domain/entity/ai-action.entity";
import type { ApprovedActionCall } from "@modules/ai-actions/domain/provider/agent-action-catalog.interface";
import type { ActionDescription } from "@modules/ai-actions/domain/value-object/action-description";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import {
  AccountLanguageService,
  type Translate,
} from "@modules/public-api/application/service/account-language.service";
import type { WorkCall } from "@modules/ai-actions/domain/repository/ai-actions-repository.interface";
import type { ToolHints } from "@modules/public-api/application/service/tool-hints";
import {
  type ToolContent,
  untrusted,
} from "@modules/public-api/application/service/tool-answer";
import type { WhatsAppTool } from "@modules/public-api/application/service/whatsapp-tools.service";
import {
  BadRequestError,
  ForbiddenError,
  ServiceUnavailableError,
} from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

/** Who acts and how what it does is written for the account's user. */
export interface ActionContext {
  accountId: string;
  agentId: string;
  /** The modules of who calls; when an approval runs, the account's. */
  modules: readonly string[];
  /** It runs what a person approved, and maybe not for the first time. */
  isApproved?: boolean;
  t: Translate;
}

/** A call that no policy decides: who makes it, and why in its words. */
export interface UnruledCall extends ActionContext {
  agent: Agent;
  tokenId: string | null;
  reason: string | null;
  /** The work of the agent's queue it answers. */
  work: WorkCall | null;
}

/** What a call is about, and which action of the agent's policy it is. */
export interface ActionPlan extends ActionDescription {
  kind: AiActionKind;
  /**
   * The arguments an approval keeps, in place of the ones that came. For a
   * call that names who it reaches by a filter: the filter is answered now
   * and the approval keeps who it found, so the user's yes runs on the people
   * they were shown, not on whoever matches days later.
   */
  frozenArgs?: unknown;
}

/**
 * One write an agent can ask for, in one place: the tool the model sees, what
 * the call is about (the line of the history, what an approval shows and which
 * chat or deal must be the agent's) and the use case that performs it.
 */
export interface AgentAction<
  Schema extends z.ZodTypeAny = z.ZodTypeAny,
  Result = unknown,
> {
  /** The tool's name. */
  name: string;
  title: string;
  description: string;
  hints: ToolHints;
  properties: Record<string, unknown>;
  required?: string[];
  /** What is enforced; `properties` is only what the model reads. */
  args: Schema;
  /**
   * Reads what the call points to and changes nothing. It runs again before
   * an approved action does: whatever it refuses then (a chat that is gone, a
   * deal that moved) fails the action instead of acting on something else.
   */
  plan(args: z.output<Schema>, context: ActionContext): Promise<ActionPlan>;
  execute(
    args: z.output<Schema>,
    context: ActionContext & {
      origin: ChangeOrigin;
      /** Of an action that waited for the user: when the agent asked. */
      requestedAt?: Date;
    },
  ): Promise<Result>;
  /** What the model reads back. Default: the result, as data. */
  answer?(result: Result): ToolContent[];
  /**
   * For the calls of this tool that are not the policy's to decide (an agent
   * can always pass its work on to the user). It gets the arguments as they
   * came, without `reason` and `workId`, before `args` reads them: when it
   * answers, the call ends there, outside the policy and never frozen for an
   * approval; null sends the call through the policy, as every other one.
   */
  unruled?(raw: unknown, call: UnruledCall): Promise<ToolContent[] | null>;
}

/** Ties an action's arguments to its schema. */
export const defineAction = <Schema extends z.ZodTypeAny, Result>(
  action: AgentAction<Schema, Result>,
): AgentAction => action as unknown as AgentAction;

const MAX_REASON = 500;

const REASON = {
  type: "string",
  maxLength: MAX_REASON,
  description:
    "Why you are doing this, in one short sentence, in the user's language. The user reads it in the history and when the action waits for an approval.",
};

const WORK_ID = {
  type: "string",
  description:
    "The workId of the work of your queue this call answers. The same call with the same workId is made only once.",
};

const WorkIdSchema = z.string().uuid();

/** What an approval freezes: enough to run the same call again. */
interface FrozenCall {
  schemaVersion?: 1;
  intentFingerprint?: string;
  revision?: DealRevision;
  ifContext?: ContextCondition;
  tool: string;
  args: unknown;
}
export function createActionRuntime(deps: {
  dealCommand: () => DealCommand;
  accountLanguageService: () => AccountLanguageService;
  findWorkCall: () => FindWorkCallUseCase;
  runAgentAction: () => RunAgentActionUseCase;
}) {
  const { dealCommand } = deps;

  const contextOf = async (
    accountId: string,
    agentId: string,
    modules: readonly string[],
  ): Promise<ActionContext> => ({
    accountId,
    agentId,
    modules,
    t: await deps.accountLanguageService().translator(accountId),
  });

  /** `reason` and `workId` are everyone's: they are taken out before an action
   *  reads its own. */
  function splitCommon(raw: unknown): {
    reason: string | null;
    workId: string | null;
    rest: unknown;
    intentId?: string;
    ifContext?: ContextCondition;
  } {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { reason: null, workId: null, rest: raw ?? {} };
    }
    const {
      reason,
      workId: sent,
      intentId: supplied,
      ifContext: rawCondition,
      ...rest
    } = raw as Record<string, unknown>;
    const intentId = z
      .string()
      .trim()
      .min(1)
      .max(160)
      .optional()
      .parse(supplied ?? (rest["idempotencyKey"] as unknown));
    const ifContext = ContextConditionSchema.optional().parse(rawCondition);
    const workId =
      sent === undefined || sent === null
        ? null
        : WorkIdSchema.parse(sent, { path: ["workId"] });
    if (reason === undefined || reason === null) {
      return { reason: null, workId, rest, ifContext, intentId };
    }
    if (typeof reason !== "string" || reason.length > MAX_REASON) {
      throw new BadRequestError(
        `reason: a text of up to ${MAX_REASON} characters`,
        undefined,
        ErrorCodes.BAD_REQUEST,
      );
    }
    return { reason, workId, rest, ifContext, intentId };
  }

  const say = (value: unknown): ToolContent => ({
    type: "text",
    text: JSON.stringify(value),
  });

  const answerOf = (action: AgentAction, result: unknown): ToolContent[] =>
    action.answer ? action.answer(result) : untrusted(result);

  function withReceipt(
    parts: ToolContent[],
    status: string,
    actionId: string,
    repeated = false,
  ): ToolContent[] {
    const first = parts[0];
    if (first?.type !== "text") return parts;
    return [
      {
        ...first,
        receipt: { status, actionId, ...(repeated && { repeated }) },
      },
      ...parts.slice(1),
    ];
  }

  const waiting = (actionId: string, t: Translate): ToolContent[] => [
    say({
      status: "pending_approval",
      actionId,
      message: t("pending.answer"),
    }),
  ];

  /** What a call that was made already answers: what the first one did, or how
   *  it is going. */
  const repeated = (
    action: AgentAction,
    earlier: AiAction,
    t: Translate,
  ): ToolContent[] => {
    const { id: actionId, status } = earlier;
    if (status === "pending")
      return withReceipt(waiting(actionId, t), status, actionId, true);
    if (status === "executed") {
      return withReceipt(
        [
          ...answerOf(action, earlier.result),
          say({ repeated: true, actionId, message: t("work.repeated") }),
        ],
        status,
        actionId,
        true,
      );
    }
    const message =
      status === "unconfirmed"
        ? "unconfirmed"
        : earlier.toJSON().mode === "handoff"
          ? "handoff"
          : "running";
    return withReceipt(
      [say({ status, actionId, message: t(`work.${message}`) })],
      status,
      actionId,
      true,
    );
  };

  /** A key made for each try says nothing about what is asked: an agent woken
   *  again for the same work writes another one. */
  const withoutKey = (args: unknown): unknown => {
    const asked = { ...(args as Record<string, unknown>) };
    delete asked["idempotencyKey"];
    return asked;
  };

  function guarded<T>(
    accountId: string,
    revision: DealRevision | undefined,
    raw: unknown,
    run: () => Promise<T>,
  ) {
    if (!revision) return run();
    const { dealId } = raw as { dealId: string };
    return dealCommand().run(accountId, dealId, revision, undefined, run);
  }

  /** The MCP tool of an action: every call goes through the agent's policy. */
  function toTool(action: AgentAction): WhatsAppTool {
    const supportsContext =
      /^(messages_send|messages_schedule|chats_handoff|contacts_|deals_)/.test(
        action.name,
      );
    return {
      name: action.name,
      title: action.title,
      description: action.description,
      readOnly: false,
      hints: action.hints,
      inputSchema: {
        type: "object",
        properties: {
          ...action.properties,
          reason: REASON,
          workId: WORK_ID,
          intentId: {
            type: "string",
            minLength: 1,
            maxLength: 160,
            description:
              "Unique per standalone intent. Reuse on retries with exactly the same inputs. An unconfirmed result requires human reconciliation in action history. Never retry it with a new ID.",
          },
          ...(supportsContext && { ifContext: conditionProperty }),
        },
        ...(action.required ? { required: action.required } : {}),
        additionalProperties: false,
      },
      run: async (raw, { access, agent, contextService }) => {
        if (!agent) {
          throw new ForbiddenError(
            "Connect through the agent's URL",
            undefined,
            ErrorCodes.AGENT_REQUIRED,
          );
        }
        const { reason, workId, rest, ifContext, intentId } = splitCommon(raw);
        const context = await contextOf(
          access.accountId,
          agent.id,
          access.features ?? [],
        );
        const intentFingerprint =
          !workId && intentId
            ? workCallOf(action.name, [rest, ifContext])
            : undefined;
        const calls = () => deps.findWorkCall();
        const findIntent = async () =>
          intentId && intentFingerprint
            ? calls().findIntent(
                access.accountId,
                agent.id,
                intentId,
                intentFingerprint,
              )
            : null;
        const prior = await findIntent();
        if (prior) return repeated(action, prior, context.t);
        const findWork = async () =>
          workId === null
            ? null
            : calls().execute({
                accountId: access.accountId,
                agentId: agent.id,
                workId,
                tool: action.name,
                args: withoutKey(rest),
              });
        const asked = await findWork();
        const work = asked?.work ?? null;
        if (asked?.earlier) return repeated(action, asked.earlier, context.t);
        const dealId = (rest as { dealId?: unknown } | null)?.dealId;
        const blocks = ifContext?.versions;
        // Freeze before checking the supplied context, never after it.
        const revision =
          typeof dealId === "string" &&
          [
            "deals_move",
            "deals_set_status",
            "deals_update",
            "deals_notes_add",
            "deals_delete",
          ].includes(action.name)
            ? await dealCommand().observe(access.accountId, dealId, {
                agentId: agent.id,
                tags:
                  !!blocks?.["deal.tags"] ||
                  Array.isArray((rest as { tagIds?: unknown }).tagIds),
                contactTags: !!blocks?.["contact.tags"],
                fields: !!blocks?.["deal.fields"],
                profile: !!blocks?.["contact.profile"],
                contactFields: !!blocks?.["contact.fields"],
                fieldIds: ifContext?.fields,
                templates: ifContext?.templates,
              })
            : null;
        // Replays return the original result even when that very write changed
        // the context. A fresh decision must pass its precondition before any
        // unruled handoff, claim or request for approval.
        if (ifContext) {
          if (!supportsContext)
            throw new BadRequestError("This action does not support ifContext");
          // Cross-module decisions are valid (e.g. a chat explains a move).
          // If both sides name the same kind of record, their IDs must agree.
          for (const key of ["contactId", "dealId", "chatId"] as const) {
            const target = (rest as Record<string, unknown>)[key];
            if (ifContext[key] && target != null && target !== ifContext[key])
              throw new BadRequestError(
                `ifContext must refer to the same ${key} as the action.`,
              );
          }
          if (!contextService) throw new ServiceUnavailableError();
          await contextService().check(ifContext, { access, agent });
        }
        const unruled = await action.unruled?.(rest, {
          ...context,
          agent,
          tokenId: access.tokenId,
          reason,
          work,
        });
        if (unruled) return unruled;
        const args: unknown = action.args.parse(rest);
        let plan: ActionPlan;
        try {
          plan = await action.plan(args, context);
        } catch (error) {
          // The same call may have run meanwhile, and what it did is why this
          // one makes no sense any more (the deal is gone).
          const twin = (await findWork())?.earlier ?? (await findIntent());
          if (twin) return repeated(action, twin, context.t);
          throw error;
        }
        const { kind, frozenArgs, ...description } = plan;
        const frozen: FrozenCall = {
          schemaVersion: 1,
          ...(intentFingerprint && { intentFingerprint }),
          tool: action.name,
          args: frozenArgs ?? rest,
          ...(revision && { revision }),
          ...(ifContext && { ifContext }),
        };
        const outcome = await deps.runAgentAction().execute({
          accountId: access.accountId,
          agent,
          tokenId: access.tokenId,
          kind,
          args: frozen,
          ...(intentId && { intentId }),
          reason,
          work,
          describe: async () => description,
          execute: (origin) =>
            guarded(access.accountId, revision ?? undefined, args, () =>
              action.execute(args, { ...context, origin }),
            ),
        });
        if (outcome.status === "repeated") {
          return repeated(action, outcome.action, context.t);
        }
        return withReceipt(
          outcome.status === "pending"
            ? waiting(outcome.actionId, context.t)
            : answerOf(action, outcome.result),
          outcome.status,
          outcome.actionId,
        );
      },
    };
  }

  /**
   * Runs what the user approved: the same call, read again from the start. An
   * action that left the catalog, or arguments it no longer accepts, fail here.
   */
  async function runApprovedAction(
    actions: readonly AgentAction[],
    call: ApprovedActionCall & Pick<ActionContext, "modules">,
    verify?: (condition: ContextCondition) => Promise<void>,
  ): Promise<unknown> {
    const frozen = call.args as Partial<FrozenCall> | null;
    if (frozen?.schemaVersion !== undefined && frozen.schemaVersion !== 1)
      throw new BadRequestError("Unsupported action schema version");
    const action = actions.find(({ name }) => name === frozen?.tool);
    if (!action) {
      throw new BadRequestError(
        "This action does not exist any more",
        undefined,
        ErrorCodes.BAD_REQUEST,
      );
    }
    const args: unknown = action.args.parse(frozen?.args ?? {});
    const context: ActionContext = {
      ...(await contextOf(call.accountId, call.agentId, call.modules)),
      isApproved: true,
    };
    const plan = await action.plan(args, context);
    if (plan.kind !== call.kind) {
      // What the call is changed since it was asked (a chat that now exists, a
      // person that became a group): not what the user said yes to.
      throw new BadRequestError(
        "This is no longer the action that was approved",
        undefined,
        ErrorCodes.BAD_REQUEST,
      );
    }
    if (frozen?.ifContext) {
      if (!verify) throw new ServiceUnavailableError();
      await verify(ContextConditionSchema.parse(frozen.ifContext));
    }
    return guarded(call.accountId, frozen?.revision, args, () =>
      action.execute(args, {
        ...context,
        origin: call.origin,
        requestedAt: call.requestedAt,
      }),
    );
  }

  return { toTool, runApprovedAction };
}
