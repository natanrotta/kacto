import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";

let finish: () => void;
const loading = new Promise<void>((resolve) => {
  finish = resolve;
});

vi.mock("@/modules/auth/context/useAuth", () => ({
  useAuth: () => ({ isLoading: false, isAuthenticated: false }),
}));

vi.mock("@/modules/auth/routes", async () => {
  const { lazy } = await import("react");
  return {
    AuthEntryPage: () => (
      <>
        <Link to="/forgot-password">Recover</Link>
        <Link to="/verify-email">Verify</Link>
      </>
    ),
    ForgotPasswordPage: lazy(async () => {
      await loading;
      return { default: () => <p>Recovered</p> };
    }),
    EmailVerificationPage: () => <p>Verification</p>,
    ResetPasswordPage: () => null,
  };
});

const { AppRouter } = await import("./AppRouter");

it("keeps the page while a lazy route loads and ignores an overtaken navigation", async () => {
  renderWithProviders(<AppRouter />, { initialEntries: ["/sign-in"] });
  const user = userEvent.setup();
  await user.click(screen.getByRole("link", { name: "Recover" }));
  expect(screen.getByRole("progressbar")).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Verify" }));
  expect(await screen.findByText("Verification")).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).toBeNull();

  await act(async () => finish());
  expect(screen.getByText("Verification")).toBeInTheDocument();
  expect(screen.queryByText("Recovered")).toBeNull();
});
