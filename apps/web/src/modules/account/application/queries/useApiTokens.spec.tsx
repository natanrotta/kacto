import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";

const account = vi.hoisted(() => ({
  listApiTokens: vi.fn(),
  createApiToken: vi.fn(),
  revokeApiToken: vi.fn(),
}));
vi.mock("@/core/di/repositories", () => ({ repositories: { account } }));

const handleError = vi.fn();
vi.mock("@/core/query/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError }),
}));

const { useApiTokensQuery } = await import("./useApiTokens");
const { useCreateApiTokenMutation, useRevokeApiTokenMutation } =
  await import("@/modules/account/application/mutations/useApiTokensMutations");

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, invalidate, wrapper };
}

const LIST = { queryKey: queryKeys.account.apiTokens() };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useApiTokens", () => {
  it("lists under its own key", async () => {
    account.listApiTokens.mockResolvedValue([{ id: "t1" }]);
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useApiTokensQuery(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(LIST.queryKey)).toEqual([{ id: "t1" }]);
  });

  it("drops the clear token from the cache when its screen closes", async () => {
    account.createApiToken.mockResolvedValue({ token: "pgo_secret" });
    const { client, invalidate, wrapper } = setup();
    const { result, unmount } = renderHook(() => useCreateApiTokenMutation(), {
      wrapper,
    });
    await act(() =>
      result.current.mutateAsync({
        name: "t",
        agentAccess: "all",
      }),
    );
    expect(invalidate).toHaveBeenCalledWith(LIST);
    unmount();
    await waitFor(() =>
      expect(client.getMutationCache().getAll()).toHaveLength(0),
    );
  });

  it("reloads the list after a revoke, even a failed one", async () => {
    const error = new Error("gone");
    account.revokeApiToken.mockRejectedValue(error);
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useRevokeApiTokenMutation(), {
      wrapper,
    });
    await act(() => result.current.mutateAsync("t1").catch(() => undefined));
    expect(handleError).toHaveBeenCalledWith(error);
    expect(invalidate).toHaveBeenCalledWith(LIST);
  });
});
