import { randomUUID } from "node:crypto";
import type { DeviceWebhookHook, WebhookPersonDTO } from "@kacto/shared-types";
import type { AnyDevice } from "@modules/devices/domain/entity/official-device.entity";
import type {
  WebhookData,
  WebhookEvent,
  WebhookType,
} from "@modules/webhooks/domain/entity/webhook-event";

/** Every id of a sample: it points to nothing. */
const SAMPLE_ID = "00000000-0000-0000-0000-000000000000";
const SAMPLE_PHONE = "5511999999999";

/** The ids the channel of the device gives, all made up. */
const SAMPLE_PERSON: Record<
  AnyDevice["type"],
  NonNullable<WebhookPersonDTO>
> = {
  WHATSAPP: person({ phone: SAMPLE_PHONE, lid: "100000000000001" }),
  WHATSAPP_OFFICIAL: person({ phone: SAMPLE_PHONE, bsuid: "BR.1" }),
  INSTAGRAM: person({ username: "kacto", igsid: "1000000000000001" }),
};

function person(
  ids: Partial<NonNullable<WebhookPersonDTO>>,
): NonNullable<WebhookPersonDTO> {
  return {
    contactId: SAMPLE_ID,
    phone: null,
    username: null,
    lid: null,
    bsuid: null,
    igsid: null,
    ...ids,
  };
}

type Sample = {
  [T in WebhookType]: { type: T; data: WebhookData[T] };
}[WebhookType];

/**
 * A made-up event of the hook, in the exact shape the device's real ones have
 * (an official or Instagram device has no JID, Instagram no phone), so the
 * receiver can be tried before anything happens. It carries `test: true`, a
 * fresh `eventId` and `seq: 0`, and never a real message or person.
 */
export function buildSampleWebhookEvent(
  device: AnyDevice,
  hook: DeviceWebhookHook,
  now: Date,
): WebhookEvent {
  const sample = sampleOf(device, hook, now);
  return {
    eventId: `evt_test_${randomUUID()}`,
    deviceId: device.id,
    seq: 0,
    timestamp: now.toISOString(),
    test: true,
    ...("chatId" in sample.data && { person: SAMPLE_PERSON[device.type] }),
    ...sample,
  } as WebhookEvent;
}

function sampleOf(
  device: AnyDevice,
  hook: DeviceWebhookHook,
  now: Date,
): Sample {
  const chatJid =
    device.type === "WHATSAPP" ? `${SAMPLE_PHONE}@s.whatsapp.net` : null;
  const phone = device.type === "INSTAGRAM" ? null : SAMPLE_PHONE;
  // A sample chat is with nobody.
  const ref = { chatId: SAMPLE_ID, messageId: SAMPLE_ID, assignee: null };
  switch (hook) {
    case "onConnect":
      return {
        type: "device.connected",
        // Never the device's own number: a sample carries no real person.
        data: { identifier: SAMPLE_PHONE },
      };
    case "onDisconnect":
      return { type: "device.disconnected", data: { reason: "test" } };
    case "onReceive":
      return {
        type: "message.received",
        data: {
          ...ref,
          chatJid,
          phone,
          senderName: "Kacto CRM",
          messageType: "text",
          preview: "Teste do Kacto CRM",
        },
      };
    case "onSend":
      return {
        type: "message.sent",
        data: {
          messageId: SAMPLE_ID,
          storedMessageId: SAMPLE_ID,
          chatId: SAMPLE_ID,
          chatJid,
          phone,
          messageType: "text",
          origin: "kacto",
          assignee: null,
        },
      };
    case "onMessageStatus":
      return {
        type: "message.status",
        data: { messageId: SAMPLE_ID, status: "READ", reason: null },
      };
    case "onWaiting":
      return {
        type: "chats.waiting",
        data: {
          reason: "chat_limit",
          chats: 1,
          waitingSince: now.toISOString(),
        },
      };
    case "onComment":
      return {
        type: "comment.received",
        data: {
          interactionId: SAMPLE_ID,
          kind: "COMMENT",
          mediaId: null,
          ...ref,
        },
      };
    case "onMention":
      return {
        type: "mention.received",
        data: { interactionId: SAMPLE_ID, mediaId: null, ...ref },
      };
  }
}
