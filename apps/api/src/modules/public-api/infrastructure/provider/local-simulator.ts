import { writeAnswer } from "../../application/service/tool-answer";
import { writeOutput } from "../../application/service/output-schema";
import { checkOperation } from "@modules/ai-actions/infrastructure/repository/check-operation";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { env } from "@core/config";
import { appendDeviceEvent } from "@core/database/append-device-event";
import { recordChatActivity } from "@core/database/chat-activity";
import { prisma } from "@core/database/prisma/prisma-client";
import { agentOf } from "@modules/public-api/application/service/assignee-argument";
import { plain } from "@modules/public-api/application/service/tool-answer";
import { SETS } from "@modules/public-api/application/service/tool-hints";
import type { WhatsAppTool } from "@modules/public-api/application/service/whatsapp-tools.service";
import { BadRequestError } from "@shared/error";

const messageText = z.string().trim().min(1).max(4000);
const replyArgs = z
  .object({ workId: z.string().uuid(), text: messageText })
  .strict();
type Simulation =
  | { chatId: string; text: string }
  | { accountId: string; agentId: string; workId: string; text: string };

function unavailable(): never {
  throw new BadRequestError(
    "Simulation requires an assigned test chat on the configured unpaired local device and a live work for replies.",
  );
}

// The CLI alone injects inbound text. The model can only answer its own work,
// once, in the same chat. No channel send, outbox row or provider receipt.
export async function simulateChat(input: Simulation) {
  const deviceId = env.DEV_SIMULATOR_DEVICE_ID;
  if (env.NODE_ENV !== "local" || !deviceId) return unavailable();
  const text = messageText.parse(input.text);
  return prisma.$transaction(async (tx) => {
    const reply = "workId" in input;
    // Serialize the reply with work_done and expiry, then lock the chat and device.
    const chatId = reply
      ? (
          await tx.$queryRaw<{ subject_id: string }[]>`
          SELECT subject_id FROM agent_work
          WHERE id = ${input.workId} AND account_id = ${input.accountId}
            AND agent_id = ${input.agentId} AND subject_type = 'chat'
            AND 'chat.message_received' = ANY(event_types)
            AND (status = 'sending' OR (status = 'delivered' AND expires_at > now()))
          FOR UPDATE`
        )[0]?.subject_id
      : input.chatId;
    if (!chatId) return unavailable();
    const [chat] = await tx.$queryRaw<
      { account_id: string; jid: string; assignee_agent_id: string }[]
    >`
      SELECT c.account_id,c.jid,c.assignee_agent_id FROM chat c
      JOIN device d ON d.id=c.device_id AND d.account_id=c.account_id
      JOIN device_whatsapp w ON w.device_id=d.id
      WHERE c.id=${chatId} AND d.id=${deviceId} AND c.deleted_at IS NULL
        AND c.assignee_agent_id IS NOT NULL AND c.jid IS NOT NULL AND NOT c.is_group
        AND d.identifier IS NULL AND w.wa_jid IS NULL AND w.status='DISCONNECTED'
        AND NOT w.auto_connect AND w.last_connected_at IS NULL
      FOR UPDATE OF c,d,w`;
    if (
      !chat ||
      (reply &&
        (chat.account_id !== input.accountId ||
          chat.assignee_agent_id !== input.agentId))
    )
      return unavailable();
    if (reply)
      await checkOperation({ ...input, kind: "send_message", chatId }, tx);
    const waMessageId = "sim-" + (reply ? input.workId : randomUUID());
    if (reply) {
      const previous = await tx.message.findUnique({
        where: {
          chat_id_wa_message_id: {
            chat_id: chatId,
            wa_message_id: waMessageId,
          },
        },
        select: { id: true },
      });
      if (previous)
        return { messageId: previous.id, simulated: true, repeated: true };
    }
    const direction = reply ? "OUTBOUND" : "INBOUND";
    const occurredAt = new Date();
    const message = await tx.message.create({
      data: {
        account_id: chat.account_id,
        device_id: deviceId,
        chat_id: chatId,
        type: direction,
        content_type: "text",
        content: JSON.stringify({ text: "[Simulação] " + text }),
        occurred_at: occurredAt,
        wa_message_id: waMessageId,
        ...(reply && { source: "mcp", sent_by_agent_id: input.agentId }),
      },
    });
    await tx.chat.update({
      where: { id: chatId },
      data: {
        last_message_at: occurredAt,
        ...(!reply && { last_inbound_at: occurredAt }),
      },
    });
    await recordChatActivity(tx, {
      chatId,
      direction,
      contentType: "text",
      waMessageId,
      occurredAt,
    });
    const ref = {
      chatId,
      chatJid: chat.jid,
      messageId: message.id,
      messageType: "text" as const,
    };
    if (reply)
      await appendDeviceEvent(tx, deviceId, "message.sent", {
        ...ref,
        origin: "pingo",
        outboxId: message.id,
      });
    else await appendDeviceEvent(tx, deviceId, "message.received", ref);
    return { messageId: message.id, simulated: true, repeated: false };
  });
}

export function localSimulatorTools(): WhatsAppTool[] {
  if (env.NODE_ENV !== "local" || !env.DEV_SIMULATOR_DEVICE_ID) return [];
  return [
    {
      name: "work_simulate_reply",
      output: writeOutput,
      title: "Simulate a local chat reply",
      readOnly: false,
      hints: SETS,
      description:
        "Local tests only. Record one simulated reply in the test chat of your active chat.message_received work. Never sends to a provider. Use work_done afterwards.",
      inputSchema: {
        type: "object",
        properties: {
          workId: { type: "string", format: "uuid" },
          text: { type: "string", maxLength: 4000 },
        },
        required: ["workId", "text"],
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) =>
        writeAnswer(
          plain(
            await simulateChat({
              ...replyArgs.parse(raw),
              accountId: access.accountId,
              agentId: agentOf(agent).id,
            }),
          ),
        ),
    },
  ];
}
