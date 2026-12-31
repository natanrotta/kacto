import { MAX_STAGES_PER_PIPELINE } from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";
import {
  PLATFORM_FEATURES,
  type AiActionKind,
  aiActionKind,
} from "@kacto/shared-types";
import { EventReader } from "@modules/activity/domain/value-object/event-reader";
import { authorizedContext } from "@modules/ai-actions/infrastructure/repository/check-operation";
import { agentWorkNotFound } from "@modules/ai-actions/application/use-case/works/agent-work-errors";
import { ForbiddenError, BadRequestError } from "@shared/error";
import { inProfile } from "../../application/service/mcp-profile";
import { allowsTool } from "../../application/service/tool-features";
import type { McpIdentity } from "./mcp-handler";

// Unlike the queue (where partially visible events are filtered individually),
// never summarize work across the reader's module or channel boundary.
export function workScope({ agent, access }: McpIdentity, team = false) {
  const features = access.features ?? [...PLATFORM_FEATURES];
  if (
    (!team && !agent) ||
    (agent && agent.accountId !== access.accountId) ||
    !allowsTool(features, "work_events", true)
  )
    throw new ForbiddenError();
  const { types, channels } = new EventReader(features);
  const permitted =
    access.agentAccess === "all"
      ? Prisma.sql`true`
      : Prisma.sql`w.agent_id=ANY(${access.agentIds}::text[])`;
  return Prisma.sql`w.account_id=${access.accountId} AND ${permitted} ${team ? Prisma.empty : Prisma.sql`AND w.agent_id=${agent!.id}`}
 AND w.event_types <@ ${[...types]}::text[]
 AND CASE w.subject_type
  WHEN 'chat' THEN EXISTS(SELECT 1 FROM chat c WHERE c.account_id=w.account_id AND c.id=w.subject_id AND c.deleted_at IS NULL AND c.type::text=ANY(${[...channels]}::text[]))
  WHEN 'device' THEN EXISTS(SELECT 1 FROM device d WHERE d.account_id=w.account_id AND d.id=w.subject_id AND d.type::text=ANY(${[...channels]}::text[]))
  ELSE true END`;
}
export async function resolveWorkContext(
  identity: McpIdentity,
  workId: string,
  actions: boolean,
) {
  const { agent, access, profile } = identity;
  if (!agent) throw new ForbiddenError();
  const { accountId } = access;
  const [row] = await prisma.$queryRaw<
    {
      subject_type: string;
      subject_id: string;
      status: string;
      expires_at: Date | null;
      requires_confirmation: boolean | null;
      via: string | null;
    }[]
  >`
 SELECT w.subject_type,w.subject_id,w.status,w.expires_at,w.requires_confirmation,w.via FROM agent_work w
 WHERE w.id=${workId} AND ${workScope(identity)}`;
  if (!row) throw agentWorkNotFound();
  const id = row.subject_id;
  const subject =
    row.subject_type === "deal"
      ? { dealId: id }
      : row.subject_type === "chat"
        ? { chatId: id }
        : row.subject_type === "contact"
          ? { contactId: id }
          : null;
  if (!subject)
    throw new BadRequestError(
      "Use work_events for batches and devices, actions_get for an action.",
    );
  const base = {
    work: {
      id: workId,
      status: row.status,
      expiresAt: row.expires_at?.toISOString() ?? null,
    },
    subject,
  };
  if (!actions) return base;
  const availableActions: Record<string, unknown>[] = [];
  const result = { ...base, availableActions };
  if (
    !agent.takesWork ||
    !(
      row.status === "sending" ||
      (row.status === "delivered" &&
        row.expires_at &&
        row.expires_at > new Date()) ||
      (row.status === "done" &&
        row.via === "webhook" &&
        row.requires_confirmation === false)
    )
  )
    return result;
  const allowed = (kind: AiActionKind, tool: string) =>
    agent.modeOf(kind) !== "blocked" &&
    inProfile(profile, tool) &&
    (!access.features || allowsTool(access.features, tool, false));
  const add = (
    kind: AiActionKind,
    tool: string,
    params: Record<string, unknown> = {},
  ) => {
    if (!allowed(kind, tool)) return;
    const mode = agent.modeOf(kind);
    availableActions.push({
      tool,
      kind,
      mode:
        mode === "direct" && !aiActionKind(kind).directAllowed
          ? "approval"
          : mode,
      ...params,
    });
  };
  async function contactActions(contactId: string) {
    if (access.features && !access.features.includes("CONTACTS")) return;
    if (authority && authority.contactId !== contactId) return;
    add("fill_contact_fields", "contacts_set_fields", { contactId });
    if (
      !authority?.event.startsWith("email.") &&
      allowed("create_deal", "deals_create")
    ) {
      const entries = await prisma.pipeline_stage.findMany({
        where: {
          account_id: accountId,
          kind: "ENTRY",
          deleted_at: null,
          pipeline: { deleted_at: null },
          ...(agent!.reach.pipelineIds.length && {
            pipeline_id: { in: agent!.reach.pipelineIds },
          }),
        },
        select: {
          id: true,
          pipeline_id: true,
          pipeline: { select: { name: true } },
        },
        orderBy: { id: "asc" },
        take: 31,
      });
      if (entries.length)
        add("create_deal", "deals_create", {
          contactId,
          entries: entries.slice(0, 30).map((s) => ({
            stageId: s.id,
            pipelineId: s.pipeline_id,
            name: s.pipeline.name,
          })),
          hasMore: entries.length > 30,
        });
    }
  }
  // Check the same reservation, version and assignment used at execution.
  let authority: Awaited<ReturnType<typeof authorizedContext>>;
  try {
    authority = await authorizedContext({
      accountId,
      agentId: agent.id,
      workId,
      ...subject,
      kind: subject.chatId
        ? "send_message"
        : subject.dealId
          ? "move_deal"
          : "fill_contact_fields",
    });
  } catch (e) {
    if (e instanceof ForbiddenError) return result;
    throw e;
  }
  if (subject.chatId) {
    const chat = await prisma.chat.findFirst({
      where: { account_id: accountId, id, deleted_at: null },
      select: {
        assignee_user_id: true,
        assignee_agent_id: true,
        is_group: true,
        type: true,
        device_id: true,
        jid: true,
        close_window_at: true,
        contact_id: true,
      },
    });
    if (
      !chat ||
      chat.assignee_user_id ||
      (chat.assignee_agent_id && chat.assignee_agent_id !== agent.id)
    )
      return result;
    const target = { deviceId: chat.device_id, to: chat.jid ?? id };
    if (
      chat.type === "WHATSAPP" ||
      (chat.close_window_at && chat.close_window_at > new Date())
    ) {
      add(
        chat.is_group ? "send_group_message" : "send_message",
        "messages_send",
        target,
      );
    }
    if (chat.type === "WHATSAPP_OFFICIAL")
      add("send_wa_template", "messages_send", { ...target, type: "template" });
    add("chat_owner", "chats_handoff", {
      deviceId: chat.device_id,
      chatJid: target.to,
    });
    if (chat.contact_id) await contactActions(chat.contact_id);
  } else if (subject.dealId) {
    const deal = await prisma.deal.findFirst({
      where: {
        deleted_at: null,
        id,
        account_id: accountId,
        assignee_agent_id: agent.id,
      },
      select: { stage_id: true, pipeline_id: true, status: true },
    });
    if (!deal) return result;
    add("deal_note", "deals_notes_add");
    add("fill_deal_fields", "deals_set_fields");
    add("edit_deal", "deals_update");
    if (deal.status === "OPEN") {
      if (allowed("move_deal", "deals_move")) {
        const stages = await prisma.pipeline_stage.findMany({
          take: MAX_STAGES_PER_PIPELINE,
          where: {
            account_id: accountId,
            pipeline_id: deal.pipeline_id,
            kind: { not: "EXIT" },
            deleted_at: null,
            pipeline: { deleted_at: null },
            id: { not: deal.stage_id },
          },
          orderBy: { position: "asc" },
          select: { id: true, name: true },
        });
        if (stages.length)
          add("move_deal", "deals_move", {
            fromStageId: deal.stage_id,
            stages,
          });
      }
      add("win_deal", "deals_set_status", { status: "WON" });
      if (allowed("lose_deal", "deals_set_status")) {
        const reasons = await prisma.deal_lost_reason.findMany({
          where: { account_id: accountId, deleted_at: null },
          orderBy: [{ label: "asc" }, { id: "asc" }],
          take: 31,
          select: { id: true, label: true },
        });
        if (reasons.length)
          add("lose_deal", "deals_set_status", {
            status: "LOST",
            reasons: reasons.slice(0, 30),
            hasMore: reasons.length > 30,
          });
      }
    } else add("reopen_deal", "deals_set_status", { status: "OPEN" });
  } else await contactActions(id);
  return result;
}
