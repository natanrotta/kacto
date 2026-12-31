import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useKnowledgeQuery } from "./useKnowledge";
const list = vi.hoisted(() => vi.fn());
vi.mock("@/core/di/repositories", () => ({
  repositories: { knowledge: { list } },
}));
vi.mock("@/core/query/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError: vi.fn() }),
}));
const data = (page: number, status: string) => ({
  data: [{ status }],
  meta: { page, limit: 25, total: 41, totalPages: 2 },
});
const tick = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
function setup() {
  vi.useFakeTimers();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }
  return renderHook((account: string) => useKnowledgeQuery(account), {
    wrapper: Wrapper,
    initialProps: "account",
  });
}
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});
it("keeps numbered pages and waits for the latest search before resetting", async () => {
  list.mockImplementation(async (page: number) => data(page, "ready"));
  const { result, unmount } = setup();
  await tick(10);
  expect(result.current.files.data?.pageSize).toBe(25);
  act(() => result.current.setPage(2));
  await tick(20);
  expect(result.current.files.data?.page).toBe(2);
  act(() => result.current.changeSearch("a"));
  await tick(150);
  act(() => result.current.changeSearch(" ab "));
  await tick(299);
  expect(list).toHaveBeenCalledTimes(2);
  await tick(10);
  expect(list).toHaveBeenCalledTimes(3);
  expect(list).toHaveBeenLastCalledWith(1, expect.any(AbortSignal), "ab");
  unmount();
});
it("polls processing documents until terminal status and stops on unmount", async () => {
  list
    .mockResolvedValueOnce(data(1, "pending"))
    .mockResolvedValueOnce(data(1, "processing"))
    .mockResolvedValue(data(1, "ready"));
  const { result, unmount } = setup();
  await tick(10);
  await tick(2510);
  await tick(2510);
  expect(result.current.files.data?.items[0]?.status).toBe("ready");
  await tick(10000);
  expect(list).toHaveBeenCalledTimes(3);
  unmount();
  await tick(3000);
  expect(list).toHaveBeenCalledTimes(3);
});

it("retains rows on pagination but clears them on an account change", async () => {
  list
    .mockResolvedValueOnce(data(1, "ready"))
    .mockImplementation(() => new Promise(() => {}));
  const { result, rerender, unmount } = setup();
  await tick(10);
  act(() => result.current.setPage(2));
  expect(result.current.files.isPlaceholderData).toBe(true);
  expect(result.current.files.data?.page).toBe(1);
  rerender("other-account");
  expect(result.current.files.data).toBeUndefined();
  expect(result.current.files.isPending).toBe(true);
  unmount();
});
