import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SupportChallengeDTO } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { renderWithProviders } from "@/test/render";
import { SupportPinForm } from "./SupportPinForm";

const challenge: SupportChallengeDTO = {
  challengeId: "c1",
  maskedEmail: "a***@example.com",
  expiresInSeconds: 300,
  resendAfterSeconds: 0,
};

function setup(overrides: Partial<Parameters<typeof SupportPinForm>[0]> = {}) {
  const props = {
    challenge,
    resendUntil: Date.now() + 300_000,
    verify: vi.fn().mockResolvedValue(undefined),
    resend: vi.fn().mockResolvedValue(challenge),
    busy: false,
    onResent: vi.fn(),
    onBack: vi.fn(),
    ...overrides,
  };
  renderWithProviders(<SupportPinForm {...props} />);
  return props;
}

async function typePin(pin: string) {
  await userEvent.click(screen.getAllByRole("textbox")[0]!);
  await userEvent.keyboard(pin);
}

describe("SupportPinForm", () => {
  it("verifies the six digits against the challenge", async () => {
    const { verify } = setup();
    const submit = screen.getByRole("button", { name: "Confirmar e entrar" });
    expect(submit).toBeDisabled();

    await typePin("123456");
    await userEvent.click(submit);

    expect(verify).toHaveBeenCalledWith("c1", "123456");
  });

  it("clears the digits and explains a wrong PIN", async () => {
    setup({
      verify: vi
        .fn()
        .mockRejectedValue(
          new AppError("no", "AUTH_EMAIL_VERIFICATION_PIN_INVALID", 400),
        ),
    });

    await typePin("000000");
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmar e entrar" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("PIN incorreto");
    expect(
      screen.getByRole("button", { name: "Confirmar e entrar" }),
    ).toBeDisabled();
  });

  it("closes the form when the PIN is gone", async () => {
    setup({
      verify: vi
        .fn()
        .mockRejectedValue(
          new AppError("no", "AUTH_EMAIL_VERIFICATION_PIN_EXPIRED", 400),
        ),
    });

    await typePin("000000");
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmar e entrar" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este PIN não está mais disponível",
    );
    expect(
      screen.queryByRole("button", { name: "Confirmar e entrar" }),
    ).toBeNull();
  });

  it("resends the PIN and hands the new challenge up", async () => {
    const next = { ...challenge, challengeId: "c2" };
    const { onResent, resend } = setup({
      resend: vi.fn().mockResolvedValue(next),
    });

    await userEvent.click(screen.getByRole("button", { name: "Reenviar PIN" }));

    await waitFor(() => expect(onResent).toHaveBeenCalledWith(next));
    expect(resend).toHaveBeenCalledWith("c1");
  });

  it("holds the resend during the cooldown", () => {
    setup({ challenge: { ...challenge, resendAfterSeconds: 60 } });

    expect(
      screen.getByRole("button", { name: "Reenviar PIN em 60s" }),
    ).toBeDisabled();
  });

  it("offers no resend once the Google step is too old", () => {
    setup({ resendUntil: Date.now() - 1 });

    expect(screen.queryByRole("button", { name: /Reenviar/ })).toBeNull();
    expect(
      screen.getByText(/entre novamente com o Google/),
    ).toBeInTheDocument();
  });

  it("goes back to the Google step", async () => {
    const { onBack } = setup();

    await userEvent.click(
      screen.getByRole("button", { name: "Voltar ao login Google" }),
    );
    expect(onBack).toHaveBeenCalled();
  });
});
