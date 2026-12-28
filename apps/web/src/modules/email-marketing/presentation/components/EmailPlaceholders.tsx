import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { EmailTemplate } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { emailPlaceholdersOf } from "@/modules/email-marketing/presentation/utils/emailPlaceholders";
import { Notice } from "@/shared/components/ui/Notice";

const SHOWN = 5;

/** Before a campaign goes out: what its template still has between square
 *  brackets, which a ready-made e-mail leaves for the account to replace. */
export const EmailPlaceholders = memo(function EmailPlaceholders({
  template,
}: {
  template: EmailTemplate | null | undefined;
}) {
  const { t } = useTranslation("emailMarketing");
  const found = useMemo(
    () => (template ? emailPlaceholdersOf(template) : []),
    [template],
  );
  if (found.length === 0) return null;
  const names = found
    .slice(0, SHOWN)
    .map((text) => `[${text}]`)
    .join(", ");
  const more = found.length - SHOWN;
  return (
    <Notice title={t("placeholders.title")}>
      {more > 0
        ? t("placeholders.more", { names, count: more })
        : t("placeholders.list", { names })}
    </Notice>
  );
});
