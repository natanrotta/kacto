import type { HomeOverviewDTO } from "@pingo/shared-types";
import type { Page, Route } from "@playwright/test";
import {
  createMockChat,
  createMockDevice,
  createMockInboxPage,
  createMockMessage,
  createMockMessagesPage,
} from "../../fixtures/test-data";

const NOW = new Date("2026-03-10T14:00:00.000Z");

const ACCOUNT = {
  id: "visual-account",
  name: "Loja da Ana",
  owner: true,
  role: "ADMIN",
  features: [
    "DEVICES",
    "DEVICE_WEBHOOKS",
    "INBOX",
    "PUBLIC_API",
    "WHATSAPP_QR",
  ],
};

export const USER = {
  id: "visual-user",
  name: "Ana Souza",
  email: "ana.souza@example.com",
  emailVerified: true,
  language: "pt-BR",
  active: ACCOUNT,
  accounts: [ACCOUNT],
  hasPassword: true,
  avatarRef: "user-01",
};

export const DEVICES = [
  createMockDevice({
    id: "visual-device-1",
    name: "Atendimento",
    identifier: "5511988887777",
    status: "CONNECTED",
    lastConnectedAt: "2026-03-10T13:40:00.000Z",
  }),
  createMockDevice({ id: "visual-device-2", name: "Vendas" }),
];

export const API_TOKENS = [
  {
    id: "visual-token",
    name: "Agente de atendimento",
    agentAccess: "all",
    agentIds: [],
    prefix: "pgo_b57c…91fe",
    createdAt: "2026-03-01T12:00:00.000Z",
    lastUsedAt: null,
  },
];

const CHATS = [
  createMockChat({
    id: "visual-chat-1",
    deviceId: DEVICES[0].id,
    jid: "beatriz@lid",
    name: "Beatriz Lima",
    lastMessageAt: "2026-03-10T13:30:00.000Z",
    lastInboundAt: "2026-03-10T13:29:00.000Z",
  }),
  createMockChat({
    id: "visual-chat-2",
    deviceId: DEVICES[0].id,
    jid: "120363000000000000@g.us",
    phone: null,
    name: "Família",
    isGroup: true,
    lastMessageAt: "2026-03-10T11:00:00.000Z",
    lastInboundAt: "2026-03-10T11:00:00.000Z",
  }),
];

/** Newest first, as the API answers. */
const MESSAGES = [
  createMockMessage({
    id: "visual-message-2",
    chatId: CHATS[0].id,
    senderName: null,
    fromMe: true,
    content: { text: "Abrimos sim, das 9h às 13h." },
    sentAt: "2026-03-10T13:30:00.000Z",
  }),
  createMockMessage({
    id: "visual-message-1",
    chatId: CHATS[0].id,
    senderName: "Beatriz Lima",
    content: { text: "Oi! Vocês abrem no sábado?" },
    sentAt: "2026-03-10T13:29:00.000Z",
  }),
];

function fulfillData(route: Route, data: unknown) {
  return route.fulfill({ json: { ok: true, data } });
}

/** Keep screenshots independent of other tests changing the shared account.
 * The E2E stack has no WhatsApp connector to create chats or online devices. */
export async function mockVisualData(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.route("**/api/auth/me", (route) => fulfillData(route, USER));
  await page.route("**/api/account/branding", (route) =>
    fulfillData(route, { displayName: null, logo: null, theme: "default" }),
  );
  await page.route("**/api/devices", (route) => fulfillData(route, DEVICES));

  await page.route("**/api/history-syncs**", (route) => fulfillData(route, []));
  await page.route("**/api/chats/summary", (route) =>
    fulfillData(route, { unreadChats: 0, serverTime: NOW.toISOString() }),
  );
  for (const device of DEVICES) {
    const path = `**/api/devices/${device.id}`;
    await page.route(path, (route) => fulfillData(route, device));
    await page.route(`${path}/webhook-deliveries`, (route) =>
      fulfillData(route, []),
    );
  }
}

export async function mockHome(page: Page) {
  await page.route("**/api/bulk-operations", (route) => fulfillData(route, []));
  await page.route("**/api/events/live**", (route) =>
    route.fulfill({ status: 204 }),
  );
  const active = {
    ...ACCOUNT,
    features: [
      ...ACCOUNT.features,
      "CONTACTS",
      "PIPELINE",
      "EMAIL_MARKETING",
      "AI_ACTIONS",
      "WHATSAPP_OFFICIAL",
      "TEMPLATES",
    ],
  };
  await page.route("**/api/auth/me", (route) =>
    fulfillData(route, { ...USER, active, accounts: [active] }),
  );
  await page.route("**/api/ai/summary", (route) =>
    fulfillData(route, { pending: 3 }),
  );
  const ana = { type: "agent", id: "ana", name: "Ana", color: 2 } as const;
  const lucas = {
    type: "agent",
    id: "lucas",
    name: "Lucas",
    color: 4,
  } as const;
  const dayAgo = (days: number) =>
    new Date(NOW.getTime() - days * 86400000).toISOString();
  await page.route("**/api/account/home?*", (route) =>
    fulfillData(route, {
      days: Array.from({ length: 30 }, (_, i) =>
        new Date(NOW.getTime() - (29 - i) * 86400000)
          .toISOString()
          .slice(0, 10),
      ),
      contacts: {
        total: 1204,
        created: Array(23).fill(0).concat([4, 9, 8, 10, 7, 16, 14]),
      },
      pipeline: {
        open:
          new URL(route.request().url()).searchParams.get("pipelineId") ===
          "renewal"
            ? 2
            : 21,
        asOf: NOW.toISOString(),
        created: Array(23)
          .fill(0)
          .concat([7, 5, 1, 4, 2, 3, 7])
          .map((count) => ({ count, valueCents: count * 88000 })),
        lost: Array(23).fill(0).concat([0, 2, 1, 0, 0, 1, 0]),
        stages: [
          {
            id: "base",
            pipelineId: "sales",
            pipelineName: "Vendas",
            name: "Base",
            color: "sky",
            count: 9,
            valueCents: 760000,
            warning: 2,
            critical: 0,
          },
          {
            id: "qualified",
            pipelineId: "sales",
            pipelineName: "Vendas",
            name: "Qualificação",
            color: "indigo",
            count: 6,
            valueCents: 540000,
            warning: 1,
            critical: 0,
          },
          {
            id: "proposal",
            pipelineId: "sales",
            pipelineName: "Vendas",
            name: "Proposta enviada",
            color: "purple",
            count: 4,
            valueCents: 385000,
            warning: 0,
            critical: 1,
          },
          {
            id: "follow",
            pipelineId: "renewal",
            pipelineName: "Renovação",
            name: "Em negociação",
            color: "teal",
            count: 2,
            valueCents: 240000,
            warning: 0,
            critical: 1,
          },
        ],
        owners: [ana, lucas],
        oldest: [
          {
            id: "d1",
            stageId: "follow",
            contactName: "Beatriz Lima",
            avatarRef: "avatar-01",
            assignee: ana,
            valueCents: 150000,
            enteredAt: dayAgo(12),
          },
          {
            id: "d2",
            stageId: "proposal",
            contactName: "Bruno Alves",
            avatarRef: "avatar-05",
            assignee: lucas,
            valueCents: 98000,
            enteredAt: dayAgo(7),
          },
          {
            id: "d3",
            stageId: "base",
            contactName: "Yasmin Reis",
            avatarRef: "avatar-12",
            assignee: null,
            valueCents: null,
            enteredAt: dayAgo(5),
          },
          {
            id: "d4",
            stageId: "qualified",
            contactName: "Leonardo Costa",
            avatarRef: "avatar-16",
            assignee: ana,
            valueCents: 66000,
            enteredAt: dayAgo(4),
          },
          {
            id: "d5",
            stageId: "base",
            contactName: "Sofia Rocha",
            avatarRef: "avatar-22",
            assignee: lucas,
            valueCents: 120000,
            enteredAt: dayAgo(3),
          },
        ],
        won: Array(23)
          .fill(0)
          .concat([1, 4, 2, 3, 0, 2, 1])
          .map((count) => ({ count, valueCents: count * 98000 })),
      },
      ai: {
        agents: [
          {
            ...ana,
            active: true,
            paused: false,
            actions: [147, ...Array(28).fill(0), 87],
            pending: 2,
          },
          {
            ...lucas,
            active: true,
            paused: false,
            actions: [66, ...Array(28).fill(0), 63],
            pending: 1,
          },
          {
            id: "rosa",
            name: "Rosa",
            color: 6,
            active: true,
            paused: true,
            actions: [32, ...Array(28).fill(0), 12],
            pending: 0,
          },
        ],
        pending: [
          {
            id: "a1",
            agent: ana,
            title: "Enviar proposta",
            status: "pending",
            createdAt: dayAgo(1),
          },
          {
            id: "a2",
            agent: lucas,
            title: "Assumir conversa",
            status: "handoff_open",
            createdAt: dayAgo(0.25),
          },
          {
            id: "a3",
            agent: ana,
            title: "Atualizar negócio",
            status: "pending",
            createdAt: dayAgo(0.125),
          },
        ],
      },
      campaigns: {
        total: 3,
        upcoming: [
          {
            id: "c1",
            name: "Ofertas de março",
            scheduledAt: dayAgo(-1),
            recipients: 823,
          },
          {
            id: "c2",
            name: "Clientes recorrentes",
            scheduledAt: dayAgo(-2.25),
            recipients: 365,
          },
          {
            id: "c3",
            name: "Novos produtos",
            scheduledAt: dayAgo(-5),
            recipients: 240,
          },
        ],
      },
      email: Array(23)
        .fill(0)
        .concat([120, 30, 80, 70, 80, 120, 60])
        .map((sent) => ({ sent, delivered: sent, opened: sent / 2 })),
      messages: Array(23)
        .fill(0)
        .concat([63, 40, 89, 53, 70, 88, 68])
        .map((received) => ({ received, sent: Math.round(received * 0.6) })),
      devices: { connected: 1, total: 2 },
      approvedTemplates: 12,
    } satisfies HomeOverviewDTO),
  );
}

export async function mockApiSettings(page: Page) {
  await page.route("**/api/account/api-tokens", (route) =>
    fulfillData(route, API_TOKENS),
  );
  await page.route("**/api/oauth/grants", (route) => fulfillData(route, []));
  await page.route("**/api/ai/agents", (route) => fulfillData(route, []));
}

export async function mockInbox(page: Page) {
  await page.route("**/api/chats/list", (route) =>
    fulfillData(route, {
      ...createMockInboxPage(CHATS),
      serverTime: NOW.toISOString(),
    }),
  );
  await page.route(
    `**/api/devices/${DEVICES[0].id}/chats/messages`,
    (route) => {
      const { chatId } = route.request().postDataJSON();
      return fulfillData(route, {
        ...createMockMessagesPage(
          MESSAGES.filter((message) => message.chatId === chatId),
        ),
        serverTime: NOW.toISOString(),
      });
    },
  );
}
