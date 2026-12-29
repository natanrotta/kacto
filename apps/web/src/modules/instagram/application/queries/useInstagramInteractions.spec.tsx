import { useReplyInteractionMutation } from "../mutations/useInstagramInteractionsMutations";
import { expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { InstagramInteraction } from "../../domain/entities/Instagram";
import { useInteractionReplies } from "./useInstagramInteractions";
const instagram = vi.hoisted(() => ({ listReplies: vi.fn(), reply: vi.fn() }));
vi.mock("@/core/di/repositories", () => ({ repositories: { instagram } }));
vi.mock("@/core/query/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError: vi.fn() }),
}));
vi.mock("@/modules/official", () => ({
  withOneRetry: (fn: () => unknown) => fn(),
}));
it("refreshes replies already opened after sending reply 22", async () => {
  const client = new QueryClient();
  const interaction = {
    id: "i",
    deviceId: "d",
    repliesNextCursor: "after-20",
    replies: Array.from({ length: 20 }, (_, i) => ({ id: String(i + 1) })),
  } as InstagramInteraction;
  const page = (...ids: string[]) => ({
    items: ids.map((id) => ({ id })),
    meta: { nextCursor: null },
  });
  instagram.listReplies
    .mockResolvedValueOnce(page("21"))
    .mockResolvedValue(page("21", "22"));
  instagram.reply.mockResolvedValue(interaction);
  const { result, unmount } = renderHook(
    () => ({
      more: useInteractionReplies(interaction),
      send: useReplyInteractionMutation(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  expect(instagram.listReplies).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.more.load();
  });
  await waitFor(() => expect(result.current.more.replies).toHaveLength(21));
  expect(result.current.more.hasMore).toBe(false);
  await act(async () => {
    await result.current.send.mutateAsync({
      interaction,
      kind: "PUBLIC",
      text: "ok",
      idempotencyKey: "reply-22",
    });
  });
  await waitFor(() => expect(result.current.more.replies).toHaveLength(22));
  unmount();
  client.clear();
});
