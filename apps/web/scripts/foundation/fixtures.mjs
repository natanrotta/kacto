import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
// Use the TypeScript loader declared by the API workspace, even without hoisting.
createRequire(new URL("../../../api/package.json", import.meta.url))("tsx/cjs");
const {
  USER,
  DEVICES,
  mockHome,
} = require("../../e2e/tests/design-system/screens-data.ts");
const {
  createMockChat,
  createMockMessage,
  createMockInboxPage,
  createMockMessagesPage,
} = require("../../e2e/fixtures/test-data.ts");
const {
  makeContact,
  makeContactImport,
} = require("../../src/test/factories.ts");
// Capture only the Home DTO from the shared visual fixtures.
let home;
await mockHome({
  route: async (url, handler) => {
    if (url.includes("/account/home"))
      await handler({
        request: () => ({ url: () => "http://127.0.0.1/api/account/home" }),
        fulfill: ({ json }) => {
          home = json.data;
        },
      });
  },
});
export const deviceId = DEVICES[0].id;
const active = {
  ...USER.active,
  features: [
    ...USER.active.features,
    "CONTACTS",
    "PIPELINE",
    "EMAIL_MARKETING",
    "AI_ACTIONS",
    "TAGS",
    "CONTACT_IMPORTS",
  ],
};
const restricted = {
  id: "restricted",
  role: "USER",
  name: "Conta B",
  owner: false,
  features: ["CONTACTS"],
};
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const p = "/pipeline/pipelines/p1";

export function fixtures(name) {
  const size = Number(name.split("-")[1]) || 3;
  const stages = list(size, (i) => ({
    id: "s" + i,
    pipelineId: "p1",
    position: i,
    kind: i === 0 ? "ENTRY" : i === size - 1 ? "EXIT" : "CUSTOM",
    color: "blue",
    name: "Etapa " + i,
    dealCount: 30,
  }));
  const group = {
    id: "g1",
    name: "Geral",
    color: "gray",
    emoji: "🚀",
    isDefault: true,
    position: 0,
  };
  const pipeline = { id: "p1", groupId: "g1", name: "Inbound", position: 0 };
  const now = new Date().toISOString();
  const tags = list(200, (i) => ({
    id: "tg" + i,
    label: "Etiqueta " + i,
    color: "blue",
    count: i,
    contactCount: i,
  }));
  const contacts = list(name === "table" ? 10000 : 50, (i) =>
    makeContact({
      id: "c" + (i + 1),
      name: "Pessoa " + i,
      phone: null,
      avatarRef: null,
      email: null,
      tags: [tags[1]],
    }),
  );
  const chats = list(name === "volume" ? 1000 : 50, (i) =>
    createMockChat({
      id: "chat-" + i,
      deviceId,
      jid: "pessoa-" + i + "@lid",
      name: "Pessoa " + i,
      contactId: i === 0 ? "c1" : null,
      unreadCount: i === 0 ? 1 : 0,
    }),
  );
  const state = {
    account: name === "restricted" ? restricted : active,
    fresh: false,
    importing: name === "cancel",
  };
  function reply(key, body, params) {
    const data = {
      "/account/home": home,
      "/auth/me": {
        ...USER,
        active: state.account,
        accounts: [active, restricted],
      },
      "/devices": DEVICES,
      "/account/branding": { displayName: null, logo: null, theme: "default" },
      "/bulk-operations": [],
      "/history-syncs": [],
      "/chats/summary": { unreadChats: chats[0].unreadCount, serverTime: now },
      "/ai/summary": { pending: 0 },
      "/contacts/imports/active": state.importing ? makeContactImport() : null,
      "/contacts/imports/imp1": makeContactImport({
        status: state.importing ? "PROCESSING" : "CANCELED",
      }),
      "/custom-fields/templates": [],
      "/ai/agents": [],
      "/ai/actions/list": { items: [], nextCursor: null },
      "/contacts/c1": contacts[0],
      "/email-marketing/campaigns": [],
      "/contacts/c1/custom-fields": { templates: [] },
      "/tags": tags,
      "/pipeline/groups": [
        {
          ...group,
          pipelines: [{ ...pipeline, stageCount: size, dealCount: size * 30 }],
        },
      ],
      [p]: { pipeline, group, stages },
      [p + "/board"]: {
        stages: stages.map((s) => ({ stageId: s.id, count: 30 })),
        total: size * 30,
        open: size * 30,
        won: 0,
        lost: 0,
      },
    };
    if (key === "/auth/select-account" && body.accountId === restricted.id) {
      state.account = restricted;
      return null;
    }
    if (key === "/contacts/imports/imp1/cancel") {
      state.importing = false;
      return makeContactImport({ status: "CANCELED" });
    }
    if (key === "/contacts/bulk") return { affected: 1 };
    if (key === "/contacts/list") {
      const rows =
        state.account === active
          ? contacts
          : [
              makeContact({
                id: "b1",
                name: "Restrito B",
                phone: null,
                email: null,
                avatarRef: null,
              }),
            ];
      return { contacts: rows, total: rows.length, nextCursor: null };
    }
    if (key === "/tags/selected")
      return tags
        .filter((t) => params.get("ids").split(",").includes(t.id))
        .map(({ id }) => ({ id }));
    if (key === "/email-marketing/campaigns/options") {
      const values = list(41, (i) => ({ id: "cp" + i, name: "Campanha " + i }));
      if (body.ids)
        return {
          items: values.filter((item) => body.ids.includes(item.id)),
          nextCursor: null,
        };
      const source = values.filter((item) =>
        item.name.includes(body.search || ""),
      );
      const start = Number(body.cursor?.id ?? 0),
        end = start + body.limit;
      return {
        items: source.slice(start, end),
        nextCursor:
          end < source.length
            ? { at: "2026-10-12T12:00:00.000Z", id: String(end) }
            : null,
      };
    }
    if (key === "/tags/page") {
      const start = Number(params.get("cursor")),
        end = Math.min(41, start + Number(params.get("limit") || 20));
      return {
        tags: tags.slice(start, end),
        nextCursor: end < 41 ? String(end) : null,
      };
    }
    if (key === p + "/deals/list")
      return {
        nextCursor: null,
        deals: list(30, (i) => {
          const id = body.stageId + "d" + i;
          return {
            id,
            pipelineId: "p1",
            stageId: body.stageId,
            status: "OPEN",
            createdAt: now,
            stageEnteredAt: now,
            contact: {
              id,
              name: "Cliente " + id,
              email: null,
              phone: null,
              avatarRef: null,
            },
            dealTags: [],
            contactTags: [],
            assignee: null,
            valueCents: null,
            lostReason: null,
            closedAt: null,
          };
        }),
      };
    if (key === "/chats/list")
      return createMockInboxPage(
        body.chatIds ? chats.filter((c) => body.chatIds.includes(c.id)) : chats,
      );
    if (key.endsWith("/scheduled-messages")) return [];
    if (key.endsWith("/chats/read")) {
      chats[0].unreadCount = 0;
      return { read: 1 };
    }
    if (key.endsWith("/chats/messages")) {
      const older = Boolean(body.before);
      const many = name === "volume";
      const messages = list(many ? 1000 : 20, (i) => {
        const j = i + (older ? 20 : state.fresh ? -1 : 0);
        return createMockMessage({
          id: j === -1 ? "fresh" : "msg-" + j,
          chatId: body.chatId,
          content: {
            text:
              j === -1
                ? "Nova mensagem"
                : "Mensagem " +
                  j +
                  (many ? "" : "\nSegunda linha\nTerceira linha\nQuarta linha"),
          },
          sentAt: new Date(Date.parse(now) - j * 60000).toISOString(),
        });
      });
      return createMockMessagesPage(messages, {
        nextBefore: many || older ? null : "msg-19",
      });
    }
    return data[key];
  }
  return { state, reply, size };
}
