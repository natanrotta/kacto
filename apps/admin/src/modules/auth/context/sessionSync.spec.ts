import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSessionDTO } from "@kacto/shared-types";
import { authRepository } from "@/modules/auth/infrastructure/authRepository";
import { notifySessionChange, observeSession } from "./sessionSync";

vi.mock("@/modules/auth/infrastructure/authRepository", () => ({
  authRepository: { getMe: vi.fn() },
}));

const session: AdminSessionDTO = {
  csrfToken: "nonce",
  expiresAt: "2027-01-01T00:00:00.000Z",
  user: { id: "u1", name: "Ana", email: "ana@example.com", isSupport: true },
};
const getMe = vi.mocked(authRepository.getMe);

describe("observeSession", () => {
  // Braces: a function returned from the hook would run as its cleanup.
  beforeEach(() => {
    getMe.mockReset();
  });

  it("restores the session from the cookie", async () => {
    getMe.mockResolvedValue(session);
    const apply = vi.fn();

    const stop = observeSession(apply);
    await vi.waitFor(() => expect(apply).toHaveBeenCalledWith(session));
    stop();
  });

  it("applies no session when the probe is refused", async () => {
    getMe.mockRejectedValue(new Error("401"));
    const apply = vi.fn();

    const stop = observeSession(apply);
    await vi.waitFor(() => expect(apply).toHaveBeenCalledWith(null));
    stop();
  });

  it("reads the cookie again when another tab signs in or out", async () => {
    let answer: ((value: AdminSessionDTO) => void) | undefined;
    getMe.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const other = { ...session, csrfToken: "other" };
    getMe.mockResolvedValueOnce(other);
    const apply = vi.fn();
    const stop = observeSession(apply);

    notifySessionChange();
    const key = Object.keys(localStorage)[0];
    window.dispatchEvent(new StorageEvent("storage", { key }));
    expect(apply).toHaveBeenLastCalledWith(null);
    await vi.waitFor(() => expect(apply).toHaveBeenLastCalledWith(other));

    // The first probe answered for the cookie the other tab replaced.
    answer?.(session);
    await Promise.resolve();
    await Promise.resolve();
    expect(apply).toHaveBeenCalledTimes(2);
    expect(apply).not.toHaveBeenCalledWith(session);
    stop();
  });

  it("ignores other keys and stops listening after cleanup", async () => {
    getMe.mockResolvedValue(session);
    const apply = vi.fn();
    const stop = observeSession(apply);
    await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(1));

    window.dispatchEvent(new StorageEvent("storage", { key: "theme" }));
    stop();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(apply).toHaveBeenCalledTimes(1);
  });
});
