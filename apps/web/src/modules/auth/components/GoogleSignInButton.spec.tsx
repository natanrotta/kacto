import { act, fireEvent, screen } from "@testing-library/react";
import type { IdConfiguration } from "@react-oauth/google";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { GoogleSignInButton } from "./GoogleSignInButton";

function googleScript() {
  return document.querySelector<HTMLScriptElement>(
    'script[src^="https://accounts.google.com/gsi/client"]',
  )!;
}

function renderButton() {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(480);
  const onSuccess = vi.fn();
  const onError = vi.fn();
  renderWithProviders(
    <GoogleSignInButton
      clientId="test"
      mode="register"
      onSuccess={onSuccess}
      onError={onError}
    />,
  );
  return { onSuccess, onError };
}

describe("GoogleSignInButton", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("renders the signup widget and forwards only a populated credential", () => {
    const initialize = vi.fn<[IdConfiguration], void>();
    const render = vi.fn();
    vi.stubGlobal("google", {
      accounts: { id: { initialize, renderButton: render } },
    });
    const { onSuccess, onError } = renderButton();
    expect(
      screen.getByRole("button", { name: /criar conta com google/i }),
    ).toBeDisabled();
    fireEvent.load(googleScript());

    expect(render).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        locale: "pt-BR",
        text: "signup_with",
        width: 400,
      }),
    );
    const { callback } = initialize.mock.calls[0]![0];
    callback!({});
    expect(onError).toHaveBeenCalledOnce();
    expect(onSuccess).not.toHaveBeenCalled();
    callback!({ credential: "test-credential" });
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(onSuccess).toHaveBeenCalledWith("test-credential");
  });

  it("offers a retry when the script loads without the Google SDK", () => {
    const { onSuccess } = renderButton();
    fireEvent.load(googleScript());
    expect(screen.getByRole("status")).toHaveTextContent(/botão do Google/i);
    expect(
      screen.getByRole("button", { name: /tentar novamente/i }),
    ).toBeEnabled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("keeps a timed-out script from completing the next attempt", () => {
    vi.useFakeTimers();
    renderButton();
    const first = googleScript();
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByRole("status")).toHaveTextContent(/botão do Google/i);
    fireEvent.click(screen.getByRole("button", { name: /tentar novamente/i }));
    expect(googleScript()).not.toBe(first);
    fireEvent.load(first);
    expect(
      screen.getByRole("button", { name: /criar conta com google/i }),
    ).toBeDisabled();
    fireEvent.error(googleScript());
    expect(screen.getByRole("status")).toBeVisible();
  });
});
