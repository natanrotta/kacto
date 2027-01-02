import {
  EMAIL_PALETTE,
  emailLogoUrl,
  renderEmailButton,
  renderKactoEmailLayout,
  resolveEmailLocale,
  stripHtml,
} from "./email-layout";

describe("resolveEmailLocale", () => {
  it("defaults to pt-BR when locale is omitted", () => {
    expect(resolveEmailLocale()).toBe("pt-BR");
  });

  it("returns the exact supported locale", () => {
    expect(resolveEmailLocale("en")).toBe("en");
    expect(resolveEmailLocale("es")).toBe("es");
    expect(resolveEmailLocale("pt-BR")).toBe("pt-BR");
  });

  it("matches the base language for regional tags", () => {
    expect(resolveEmailLocale("es-AR")).toBe("es");
    expect(resolveEmailLocale("en-US")).toBe("en");
  });

  it("falls back to pt-BR for unknown locales", () => {
    expect(resolveEmailLocale("de")).toBe("pt-BR");
    expect(resolveEmailLocale("xx-YY")).toBe("pt-BR");
  });
});

describe("stripHtml", () => {
  it("removes tags but keeps text", () => {
    expect(stripHtml("a <strong>b</strong> c")).toBe("a b c");
  });
});

describe("renderKactoEmailLayout", () => {
  const baseVars = {
    locale: "pt-BR" as const,
    subject: "Assunto",
    previewText: "Prévia",
    brand: "Kacto CRM",
    brandTagline: "Kacto CRM",
    logoUrl: emailLogoUrl("https://app.example.com/"),
    bodyHtml: "<p>corpo</p>",
    footerHtml: "<p>rodapé</p>",
  };

  it("returns a full HTML document with the resolved lang", () => {
    const html = renderKactoEmailLayout({ ...baseVars, locale: "en" });
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('lang="en"');
  });

  it("renders the Kacto CRM logo with the absolute URL and brand alt", () => {
    const html = renderKactoEmailLayout(baseVars);
    expect(html).toContain('src="https://app.example.com/kacto-email.png"');
    expect(html).toContain('alt="Kacto CRM"');
    expect(html).toContain('width="158" height="39"');
    expect(html).toContain(`bgcolor="${EMAIL_PALETTE.backdrop}"`);
  });

  it("injects the caller's body and footer HTML", () => {
    const html = renderKactoEmailLayout(baseVars);
    expect(html).toContain("<p>corpo</p>");
    expect(html).toContain("<p>rodapé</p>");
  });

  it("uses the shared canvas without legacy accents", () => {
    const html = renderKactoEmailLayout(baseVars);
    expect(html).toContain(EMAIL_PALETTE.canvas);
    expect(html).not.toContain("#059669");
    expect(html).not.toContain("#3b82f6");
    expect(html).not.toContain("#f5f7fb");
  });

  it("escapes the values it owns (subject, preview, logo URL)", () => {
    const html = renderKactoEmailLayout({
      ...baseVars,
      subject: "<b>x</b>",
      logoUrl: "https://app/logo.svg?a=1&b=2",
    });
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain("https://app/logo.svg?a=1&amp;b=2");
  });
});

describe("renderEmailButton", () => {
  it("renders a branded button with the escaped href and label", () => {
    const html = renderEmailButton("https://app/reset?a=1&b=2", "Redefinir");
    expect(html).toContain(`background-color:${EMAIL_PALETTE.brandButton}`);
    expect(html).toContain("https://app/reset?a=1&amp;b=2");
    expect(html).toContain(">Redefinir</a>");
  });

  it("escapes markup injected via the label", () => {
    const html = renderEmailButton("https://app", "<script>x</script>");
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
