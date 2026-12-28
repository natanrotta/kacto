import { StrictMode, type PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { repositories } from "@/core/di/repositories";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "./useAuth";

afterEach(() => {
  vi.restoreAllMocks();
});

it("probes the session once when StrictMode replays the provider mount", async () => {
  const load = vi
    .spyOn(repositories.auth, "getCurrentUser")
    .mockResolvedValue(null);
  const client = new QueryClient();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <StrictMode>
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <AuthProvider>{children}</AuthProvider>
          </QueryClientProvider>
        </MemoryRouter>
      </StrictMode>
    );
  }
  const { result, unmount } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(load).toHaveBeenCalledTimes(1);
  unmount();
  client.clear();
});
