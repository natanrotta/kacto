import type { EmailFormat } from "@kacto/shared-types";
import { emailTemplateFormatFixed } from "./email-errors";

/** An edit brings the body in the template's own format, or none (422). */
export function assertTemplateFormat(
  format: EmailFormat,
  changes: { html?: string | undefined; text?: string | undefined },
): void {
  const other = format === "HTML" ? changes.text : changes.html;
  if (other !== undefined) throw emailTemplateFormatFixed();
}
