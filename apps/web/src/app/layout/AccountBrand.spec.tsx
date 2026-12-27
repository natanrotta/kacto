import { describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import { DEFAULT_BRANDING } from "@pingo/shared-types";
import i18n from "@/shared/i18n";
import { renderWithProviders } from "@/test/render";
import { AccountBrand } from "./AccountBrand";

const getBranding = vi.hoisted(() => vi.fn());
vi.mock("@/core/di/repositories", () => ({
  repositories: { account: { getBranding } },
}));

describe("AccountBrand", () => {
  it("clears the previous title, accent and translated brand on account switch and logout", async () => {
    const title = document.title;
    const accent = () =>
      document.documentElement.style.getPropertyValue(
        "--chakra-colors-bg-brand-solid",
      );
    const copy = () => i18n.t("settings:page.nav.preferences.description");
    getBranding
      .mockResolvedValueOnce({
        ...DEFAULT_BRANDING,
        displayName: "Aurora",
        theme: "forest",
      })
      .mockResolvedValueOnce({ ...DEFAULT_BRANDING, displayName: "Acme" });
    const { rerender, unmount } = renderWithProviders(
      <AccountBrand account="a" />,
    );
    await waitFor(() => expect(document.title).toBe("Aurora"));
    expect(copy()).toContain("Aurora");
    expect(accent()).not.toBe("");
    rerender(<AccountBrand account="b" />);
    expect(document.title).toBe(title);
    expect(accent()).toBe("");
    expect(copy()).not.toContain("Aurora");
    await waitFor(() => expect(document.title).toBe("Acme"));
    expect(copy()).toContain("Acme");
    unmount();
    expect(document.title).toBe(title);
    expect(copy()).toContain("Pingo");
  });
});
