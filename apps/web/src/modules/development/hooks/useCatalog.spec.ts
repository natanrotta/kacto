import { describe, expect, it } from "vitest";
import { catalog, sampleId } from "./useCatalog";

describe("component catalog", () => {
  it("keeps one canonical entry for each shared component and a real example for each route", async () => {
    const components = import.meta.glob<string>(
      [
        "/src/design-system/**/*.tsx",
        "/src/entities/**/*.tsx",
        "!**/primitives/**",
        "!**/*.spec.tsx",
        "!**/*.catalog.tsx",
        "/src/app/router/PageTransition.tsx",
        "/src/app/router/FilterBarSkeleton.tsx",
        "/src/app/router/RouteContentSkeleton.tsx",
        "/src/app/router/RouteErrorBoundary.tsx",
        "/src/modules/conversations/components/MessageActionBar.tsx",
        "/src/modules/conversations/components/ReactionPicker.tsx",
        "/src/modules/conversations/components/ReplyChip.tsx",
        "/src/modules/conversations/components/ChatListSkeleton.tsx",
        "/src/modules/auth/components/PasswordStrengthIndicator.tsx",
        "/src/app/layout/AppVersion.tsx",
        "/src/app/layout/CornerStack.tsx",
        "/src/app/layout/NavCount.tsx",
        "/src/app/layout/ShellFrame.tsx",
        "/src/app/layout/UnreadDot.tsx",
        "/src/app/layout/LanguageFlag.tsx",
        "/src/modules/bulk-operations/components/BulkProgress.tsx",
        "/src/modules/pipeline/components/EntityCardSkeleton.tsx",
        "/src/modules/contacts/components/AvatarGalleryModal.tsx",
        "/src/modules/email-marketing/components/CodeView.tsx",
        "/src/app/GlobalErrorBoundary.tsx",
        "/src/modules/settings/components/UserAvatarGalleryModal.tsx",
      ],
      { query: "?raw", import: "default", eager: true },
    );
    const names = Object.values(components).flatMap((source) =>
      Array.from(
        source.matchAll(
          /^export (?:function|class|const) ([A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*)\b/gm,
        ),
        (match) => match[1],
      ),
    );
    const records = catalog.flatMap((entry) => entry.components);
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(catalog.map((entry) => entry.id)).size).toBe(catalog.length);
    expect(new Set(records).size).toBe(records.length);
    expect(records.sort()).toEqual(
      [
        ...names,
        "Button",
        "Tipografia",
        "Cores",
        "Sombras",
        "icons",
        "Espaçamento",
        "Tema",
        "Marca",
      ].sort(),
    );
    for (const entry of catalog) {
      expect(entry.id).toMatch(/^[a-z0-9-]+$/);
      expect(entry.rule.trim()).not.toBe("");
      expect(entry.avoid?.trim(), entry.id).toBeTruthy();
      expect(await entry.loadSource()).toContain("Preview:");
    }
  });
  it("keeps links to individual examples unique within each page", () => {
    for (const entry of catalog) {
      if (entry.group === "fundamentos") continue;
      const ids = [
        entry.example,
        ...entry.variants,
        ...(entry.states ?? []),
      ].map(sampleId);
      expect(new Set(ids).size, entry.id).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    }
  });
  it("keeps reusable controls in shared and out of screen-local copies", () => {
    const screens = import.meta.glob<string>(
      [
        "/src/{app,modules}/**/*.tsx",
        "!**/*.spec.tsx",
        "!**/modules/development/**",
        "!/src/app/router/PageTransition.tsx",
        "!/src/app/router/FilterBarSkeleton.tsx",
        "!/src/app/router/RouteContentSkeleton.tsx",
        "!/src/app/router/RouteErrorBoundary.tsx",
        "!/src/modules/conversations/components/MessageActionBar.tsx",
        "!/src/modules/conversations/components/ReactionPicker.tsx",
        "!/src/modules/conversations/components/ReplyChip.tsx",
        "!/src/modules/conversations/components/ChatListSkeleton.tsx",
        "!/src/modules/auth/components/PasswordStrengthIndicator.tsx",
        "!/src/app/layout/AppVersion.tsx",
        "!/src/app/layout/CornerStack.tsx",
        "!/src/app/layout/NavCount.tsx",
        "!/src/app/layout/ShellFrame.tsx",
        "!/src/app/layout/UnreadDot.tsx",
        "!/src/app/layout/LanguageFlag.tsx",
        "!/src/modules/bulk-operations/components/BulkProgress.tsx",
        "!/src/modules/pipeline/components/EntityCardSkeleton.tsx",
        "!/src/modules/contacts/components/AvatarGalleryModal.tsx",
        "!/src/modules/email-marketing/components/CodeView.tsx",
        "!/src/app/GlobalErrorBoundary.tsx",
        "!/src/modules/settings/components/UserAvatarGalleryModal.tsx",
      ],
      { query: "?raw", import: "default", eager: true },
    );
    const shared = new Set(catalog.flatMap((entry) => entry.components));
    const violations: string[] = [];
    for (const [path, code] of Object.entries(screens)) {
      for (const [, name] of code.matchAll(
        /^(?:export )?(?:function|class|const) ([A-Z]\w+)\b/gm,
      )) {
        if (shared.has(name)) violations.push(`${path} duplicates ${name}`);
      }
      if (
        /<Spinner\b|<(?:select|chakra\.select|NativeSelect(?:Root)?)\b|window\.confirm\(/.test(
          code,
        )
      ) {
        violations.push(
          `${path} bypasses LoadingIndicator, SelectField or ConfirmDialog`,
        );
      }
    }
    expect(Object.keys(screens).length).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });

  it("counts product imports and excludes tests and the gallery", async () => {
    const { default: usage, contracts } =
      await import("virtual:pingo-guide-usage");
    expect(contracts.DataTable.props).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "virtualize", initial: "true" }),
      ]),
    );
    expect(contracts.ChatBubble.layer).toBe("entity");
    expect(contracts.Pagination.layer).toBe("global");
    expect(usage.DataTable).toEqual(
      expect.arrayContaining(["contacts", "team"]),
    );
    expect(usage.RoundCheck).toEqual(
      expect.arrayContaining(["email-marketing", "pipeline"]),
    );
    expect(Object.values(usage).flat()).not.toContain("development");
  });
});
