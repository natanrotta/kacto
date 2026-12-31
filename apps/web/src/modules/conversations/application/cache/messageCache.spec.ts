import { describe, expect, it } from "vitest";
import { makeMessage } from "@/test/factories";
import {
  mergeHead,
  messagesOf,
  patchMessage,
  placeOf,
  trimMessages,
  type MessagesCache,
  type MessagesPage,
} from "./messageCache";

const message = (id: string, minute: number) =>
  makeMessage({
    id,
    sentAt: new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString(),
  });

const page = (
  messages: ReturnType<typeof message>[],
  nextBefore: string | null = null,
): MessagesPage => ({
  messages,
  nextBefore,
  nextAfter: null,
  windowClosesAt: null,
  windowSource: null,
  humanReplyUntil: null,
  serverTime: "2026-01-01T12:00:00.000Z",
  receivedAt: 0,
});

const cache = (...pages: MessagesPage[]): MessagesCache => ({
  pages,
  pageParams: pages.map((_, index) => (index === 0 ? null : `p${index}`)),
});

const ids = (messages: { id: string }[]) => messages.map(({ id }) => id);

describe("mergeHead", () => {
  it("keeps the older pages under a fresh newest page that reaches them", () => {
    const loaded = cache(
      page([message("4", 4), message("3", 3)], "c3"),
      page([message("2", 2), message("1", 1)]),
    );
    const merged = mergeHead(
      loaded,
      page([message("5", 5), message("4", 4)], "c4"),
    );
    expect(ids(messagesOf(merged.pages))).toEqual(["1", "2", "3", "4", "5"]);
    expect(merged.pageParams).toEqual([null, "c4"]);
    expect(merged.pages[1].nextBefore).toBeNull();
  });

  it("packs 1000 single-message updates without losing history or its cursor", () => {
    const head = (n: number) =>
      page(
        Array.from({ length: 20 }, (_, i) => message(String(n - i), n - i)),
        "before" + (n - 19),
      );
    let data = cache(head(20));
    for (let i = 21; i <= 1020; i++) data = mergeHead(data, head(i));
    expect(data.pages).toHaveLength(51);
    expect(data.pageParams).toEqual([
      null,
      ...data.pages.slice(0, -1).map((p) => p.nextBefore),
    ]);
    expect(data.pages[50].nextBefore).toBe("before1");
    expect(ids(messagesOf(data.pages))).toEqual(
      Array.from({ length: 1020 }, (_, i) => String(i + 1)),
    );
    expect(trimMessages(data).pages).toEqual([head(1020)]);
  });

  it("keeps only the fresh page when more than a page came meanwhile", () => {
    const loaded = cache(
      page([message("2", 2)], "c2"),
      page([message("1", 1)]),
    );
    const merged = mergeHead(
      loaded,
      page([message("9", 9), message("8", 8)], "c8"),
    );
    expect(merged.pages).toHaveLength(1);
    expect(ids(messagesOf(merged.pages))).toEqual(["8", "9"]);
  });

  it("is the whole conversation when the fresh page has no older one", () => {
    const merged = mergeHead(
      cache(page([message("1", 1)], "c1"), page([message("0", 0)])),
      page([message("1", 1)]),
    );
    expect(ids(messagesOf(merged.pages))).toEqual(["1"]);
  });
});

describe("patchMessage", () => {
  it("writes a message where it is loaded, and takes one out", () => {
    const loaded = cache(
      page([message("2", 2)], "c2"),
      page([message("1", 1)]),
    );
    const edited = { ...message("1", 1), content: { text: "editada" } };
    const patched = patchMessage(loaded, "1", edited);
    expect(messagesOf(patched.pages)[0].content?.text).toBe("editada");
    expect(ids(messagesOf(patchMessage(loaded, "2", null).pages))).toEqual([
      "1",
    ]);
  });

  it("is the same cache when the message is not loaded", () => {
    const loaded = cache(page([message("1", 1)]));
    expect(patchMessage(loaded, "x", null)).toBe(loaded);
  });
});

describe("placeOf", () => {
  it("says whether a message is in the newest page, an older one, or none", () => {
    const loaded = cache(
      page([message("2", 2)], "c2"),
      page([message("1", 1)]),
    );
    expect(placeOf(loaded, "2")).toBe("head");
    expect(placeOf(loaded, "1")).toBe("older");
    expect(placeOf(loaded, "x")).toBeNull();
    expect(placeOf(undefined, "1")).toBeNull();
  });
});

describe("messagesOf", () => {
  it("reads oldest first, and a message in two pages counts once", () => {
    const pages = [
      page([message("3", 3), message("2", 2)]),
      page([message("2", 2), message("1", 1)]),
    ];
    expect(ids(messagesOf(pages))).toEqual(["1", "2", "3"]);
    expect(messagesOf(undefined)).toEqual([]);
  });
});

describe("trimMessages", () => {
  it("keeps only the newest page", () => {
    const trimmed = trimMessages(
      cache(page([message("2", 2)], "c2"), page([message("1", 1)])),
    );
    expect(trimmed.pages).toHaveLength(1);
    expect(trimmed.pageParams).toEqual([null]);
  });
});
