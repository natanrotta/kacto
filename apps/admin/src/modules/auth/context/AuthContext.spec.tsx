import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSessionDTO } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { toaster } from "@/design-system/primitives/toaster";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { authRepository } from "@/modules/auth/infrastructure/authRepository";
import { AuthProvider } from "./AuthContext";

vi.mock("@/modules/auth/infrastructure/authRepository", () => ({
  authRepository: {
    getMe: vi.fn(),
    signOut: vi.fn(),
    verifyPin: vi.fn(),
    googleSignIn: vi.fn(),
    resendPin: vi.fn(),
  },
}));

const repository = vi.mocked(authRepository);
const HOUR = 3_600_000;

function session(expiresIn = HOUR): AdminSessionDTO {
  return {
    csrfToken: "nonce",
    expiresAt: new Date(Date.now() + expiresIn).toISOString(),
    user: { id: "u1", name: "Ana", email: "ana@example.com", isSupport: true },
  };
}

function Probe() {
  const { user, isLoading, signOut, verifyPin } = useAuth();
  return (
    <>
      <p>{isLoading ? "loading" : (user?.name ?? "signed out")}</p>
      <button onClick={() => void signOut()}>out</button>
      <button onClick={() => void verifyPin("c1", "123456")}>verify</button>
    </>
  );
}

function setup() {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return client;
}

describe("AuthProvider", () => {
  const toast = vi.spyOn(toaster, "create");

  beforeEach(() => {
    vi.resetAllMocks();
    toast.mockReturnValue("toast");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("restores the session from the cookie", async () => {
    repository.getMe.mockResolvedValue(session());
    setup();

    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(await screen.findByText("Ana")).toBeInTheDocument();
  });

  it("opens the session with the PIN and drops what the cache held", async () => {
    repository.getMe.mockRejectedValue(
      new AppError("no", "AUTH_TOKEN_MISSING", 401),
    );
    repository.verifyPin.mockResolvedValue(session());
    const client = setup();
    await screen.findByText("signed out");
    client.setQueryData(["site-leads"], ["read under another session"]);

    await userEvent.click(screen.getByRole("button", { name: "verify" }));

    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(repository.verifyPin).toHaveBeenCalledWith("c1", "123456");
    expect(client.getQueryData(["site-leads"])).toBeUndefined();
  });

  it("ends the session at its absolute expiry", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    repository.getMe.mockResolvedValue(session(60_000));
    setup();
    await screen.findByText("Ana");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText("signed out")).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Sessão encerrada" }),
    );
  });

  it("ends an expired session when the tab is looked at again", async () => {
    repository.getMe.mockResolvedValue(session());
    setup();
    await screen.findByText("Ana");

    // The tab slept past the expiry and its timer never fired.
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 2 * HOUR);
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    now.mockRestore();

    expect(screen.getByText("signed out")).toBeInTheDocument();
  });

  it("signs out and tells the other tabs", async () => {
    repository.getMe.mockResolvedValue(session());
    repository.signOut.mockResolvedValue(null);
    setup();
    await screen.findByText("Ana");

    await userEvent.click(screen.getByRole("button", { name: "out" }));

    expect(await screen.findByText("signed out")).toBeInTheDocument();
    expect(Object.keys(localStorage)).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("treats a session the API no longer knows as signed out", async () => {
    repository.getMe.mockResolvedValue(session());
    repository.signOut.mockRejectedValue(
      new AppError("no", "AUTH_TOKEN_REVOKED", 401),
    );
    setup();
    await screen.findByText("Ana");

    await userEvent.click(screen.getByRole("button", { name: "out" }));

    expect(await screen.findByText("signed out")).toBeInTheDocument();
    expect(Object.keys(localStorage)).toHaveLength(1);
    expect(toast).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" }),
    );
  });

  it("keeps the session when the sign-out cannot be confirmed", async () => {
    repository.getMe.mockResolvedValue(session());
    repository.signOut.mockRejectedValue(
      new AppError("down", "NETWORK_ERROR", 0),
    );
    setup();
    await screen.findByText("Ana");

    await userEvent.click(screen.getByRole("button", { name: "out" }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" }),
      ),
    );
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(Object.keys(localStorage)).toHaveLength(0);
  });
});
