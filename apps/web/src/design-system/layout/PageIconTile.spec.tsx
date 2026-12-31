import { describe, expect, it, vi } from "vitest";
import { FiMail } from "@/design-system/foundations/icons";
import { renderWithProviders } from "@/test/render";
import * as motion from "@/design-system/motion";
import { PageHeader } from "./PageHeader";
import { PageIconTile } from "./PageIconTile";

describe("PageIconTile", () => {
  it("is a decorative tile", () => {
    const { container } = renderWithProviders(<PageIconTile icon={FiMail} />);

    expect(
      container.querySelector('[data-cy="page-icon-tile"]'),
    ).toHaveAttribute("aria-hidden");
  });

  it("is the tile the page header puts before the title", () => {
    const { container } = renderWithProviders(
      <PageHeader icon={FiMail} title="E-mail" />,
    );

    expect(
      container.querySelector('[data-cy="page-icon-tile"]'),
    ).toBeInTheDocument();
  });

  it("keeps the header and glyph still on entry and at rest", () => {
    const cascade = vi.spyOn(motion, "playCascade");
    const composite = vi.spyOn(motion, "playComposite");
    try {
      const { container } = renderWithProviders(
        <PageHeader icon={FiMail} title="E-mail" />,
      );
      const glyph = container.querySelector('[data-cy="page-icon-tile"] svg')!;
      expect(getComputedStyle(glyph).animationName).not.toContain("float");
      expect(cascade).not.toHaveBeenCalled();
      expect(composite).not.toHaveBeenCalled();
    } finally {
      cascade.mockRestore();
      composite.mockRestore();
    }
  });

  it("gives way to the breadcrumb on a child page", () => {
    const { container } = renderWithProviders(
      <PageHeader
        icon={FiMail}
        title="Novo template"
        parent={{ label: "E-mail", to: "/email-marketing" }}
      />,
    );

    expect(container.querySelector('[data-cy="page-icon-tile"]')).toBeNull();
  });
});
