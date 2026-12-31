import { InMemoryScheduledMessagesRepository } from "@modules/conversations/test/in-memory-scheduled-messages.repository";
import { i18n } from "@shared/i18n";
import { ListScheduledMessagesUseCase } from "./list-scheduled-messages.use-case";

const at = (hour: number) => new Date(Date.UTC(2026, 11, 12, hour));

describe("ListScheduledMessagesUseCase", () => {
  let scheduled: InMemoryScheduledMessagesRepository;
  let sut: ListScheduledMessagesUseCase;

  beforeAll(async () => {
    await i18n.loadNamespaces("errors");
    await i18n.loadLanguages(["pt-BR", "en"]);
  });

  beforeEach(() => {
    scheduled = new InMemoryScheduledMessagesRepository();
    sut = new ListScheduledMessagesUseCase(scheduled);
  });

  it("pages open messages across chats within the seat and account", async () => {
    for (const id of ["a", "b"])
      scheduled.add({
        id,
        chatId: id,
        deviceId: "allowed",
        scheduledAt: at(10),
      });
    scheduled.add({ deviceId: "allowed", accountId: "another" });
    scheduled.add({ deviceId: "hidden" });
    scheduled.add({ deviceId: "allowed", status: "CANCELED" });
    const first = await sut.account("account-1", ["allowed"], "en", {
      limit: 1,
    });
    expect(first.items.map((x) => x.id)).toEqual(["a"]);
    const next = await sut.account("account-1", ["allowed"], "en", {
      cursor: first.meta.nextCursor!,
    });
    expect(next.items.map((x) => x.id)).toEqual(["b"]);
    expect((await sut.account("account-1", [], "en", {})).items).toEqual([]);
  });
  it("limits search to complete Brazilian calendar days and binds cursors to both filters", async () => {
    for (const [id, iso] of [
      "2026-12-12T02:59:59.999Z",
      "2026-12-12T03:00:00Z",
      "2026-12-13T02:59:59.999Z",
      "2026-12-13T03:00:00Z",
    ].entries())
      scheduled.add({
        id: String(id),
        scheduledAt: new Date(iso),
        body: "Bom dia",
      });
    scheduled.add({ id: "other", scheduledAt: at(9), body: "Boa tarde" });
    const query = {
      limit: 1,
      from: "2026-12-12",
      to: "2026-12-12",
      search: "DIA",
    };
    const first = await sut.account("account-1", undefined, "en", query);
    expect(first.items.map((i) => i.id)).toEqual(["1"]);
    const cursor = first.meta.nextCursor!;
    const next = await sut.account("account-1", undefined, "en", {
      ...query,
      cursor,
    });
    expect(next.items.map((i) => i.id)).toEqual(["2"]);
    expect(next.meta.nextCursor).toBeNull();
    for (const changed of [{ to: "2026-12-13" }, { search: "Bom" }])
      await expect(
        sut.account("account-1", undefined, "en", {
          ...query,
          ...changed,
          cursor,
        }),
      ).rejects.toThrow();
  });
  it("lists what waits and what failed of the chat, the earliest first", async () => {
    scheduled.add({ id: "late", chatId: "c1", scheduledAt: at(15) });
    scheduled.add({
      id: "failed",
      chatId: "c1",
      scheduledAt: at(9),
      status: "FAILED",
      error: "WINDOW_CLOSED",
    });
    scheduled.add({ id: "sent", chatId: "c1", status: "SENT", messageId: "m" });
    scheduled.add({ id: "canceled", chatId: "c1", status: "CANCELED" });
    scheduled.add({ id: "other-chat", chatId: "c2" });

    const { items } = await sut.execute("account-1", "c1", "pt-BR");
    expect(items.map(({ id }) => id)).toEqual(["failed", "late"]);
  });

  it("says why one failed in the language of who reads", async () => {
    scheduled.add({ chatId: "c1", status: "FAILED", error: "CHAT_NOT_FOUND" });
    const [pt] = (await sut.execute("account-1", "c1", "pt-BR")).items;
    const [en] = (await sut.execute("account-1", "c1", "en")).items;
    expect(pt?.error).toEqual({
      code: "CHAT_NOT_FOUND",
      message: "Conversa não encontrada",
    });
    expect(en?.error?.message).toBe("Chat not found");
  });

  it("reads a code with no sentence as the general failure", async () => {
    scheduled.add({ chatId: "c1", status: "FAILED", error: "NOT_A_CODE" });
    const [item] = (await sut.execute("account-1", "c1", "en")).items;
    expect(item?.error).toEqual({
      code: "NOT_A_CODE",
      message: "The scheduled message could not be sent",
    });
  });

  it("includes old failures, summarizes the next send and scopes the cursor to the chat", async () => {
    for (let i = 0; i < 21; i++)
      scheduled.add({
        id: "f" + String(i).padStart(2, "0"),
        chatId: "c1",
        scheduledAt: at(8),
        status: "FAILED",
      });
    scheduled.add({ id: "send", chatId: "c1", scheduledAt: at(14) });
    const first = await sut.execute("account-1", "c1", "en");
    expect(first.items).toHaveLength(20);
    expect(first.nextWaiting?.id).toBe("send");
    expect(first.summary).toEqual({
      failed: 21,
      waiting: 1,
      nextAt: at(14).toISOString(),
    });
    const cursor = first.meta.nextCursor!;
    const second = await sut.execute("account-1", "c1", "en", { cursor });
    expect(second.items.map((row) => row.id)).toEqual(["f20", "send"]);
    expect(second.meta.nextCursor).toBeNull();
    await expect(
      sut.execute("account-1", "c2", "en", { cursor }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("has nothing for a chat of another account", async () => {
    scheduled.add({ chatId: "c1" });
    expect(await sut.execute("account-2", "c1", "pt-BR")).toEqual({
      items: [],
      meta: { mode: "cursor", limit: 20, nextCursor: null },
    });
  });
});
