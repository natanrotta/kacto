import {
  EMAIL_TEMPLATE_HTML_REFUSALS,
  EMAIL_TEMPLATE_LIMITS,
  emailTemplateRefusal,
  ErrorCodes,
  type EmailTemplateHtmlRefusal,
  type EmailTemplateVariableRefusedDetails,
} from "@pingo/shared-types";
import { AppError } from "@/core/errors/AppError";
import type {
  CreateEmailTemplateInput,
  EmailBody,
  EmailFormat,
  EmailTemplate,
  UpdateEmailTemplateInput,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { formatHtml } from "@/modules/email-marketing/utils/htmlFormat";
import { htmlBytes } from "@/modules/email-marketing/utils/htmlUpload";

export interface TemplateDraft {
  name: string;
  subject: string;
  /** Chosen for a new template; a saved one keeps its own. */
  format: EmailFormat;
  /** Both, so that changing the format back finds what was written. Only the
   *  one of the format is checked, shown and saved. */
  html: string;
  text: string;
}

export type TemplateField = Exclude<keyof TemplateDraft, "format">;

/** The field of the body, by the format. */
export const bodyFieldOf = ({ format }: Pick<TemplateDraft, "format">) =>
  format === "TEXT" ? "text" : "html";

/** The body as the preview renders it. */
export const bodyOf = ({ format, html, text }: TemplateDraft): EmailBody =>
  format === "TEXT"
    ? { format, html: null, text }
    : { format, html, text: null };

/** An i18n key of `emailMarketing`, with what its text names. */
export interface TemplateError {
  key: string;
  values?: { variables: string };
}
export type TemplateErrors = Partial<Record<TemplateField, TemplateError>>;

export const EMPTY_TEMPLATE: TemplateDraft = {
  name: "",
  subject: "",
  format: "HTML",
  html: "",
  text: "",
};

/** The template as the editor shows it: its HTML formatted to be read. */
export const draftOf = (template: EmailTemplate): TemplateDraft => ({
  name: template.name,
  subject: template.subject,
  format: template.format,
  html: template.html === null ? "" : formatHtml(template.html),
  text: template.text ?? "",
});

const variableErrors = ({
  field,
  reason,
  variables,
}: EmailTemplateVariableRefusedDetails): TemplateErrors => ({
  [field]: {
    key: `editor.errors.variables.${reason}`,
    values: { variables: variables.join(", ") },
  },
});

/** Without what the API takes out before it reads the variables. */
const withoutHidden = (html: string): string =>
  html.replace(
    /<!--[\s\S]*?(?:-->|$)|<script\b[\s\S]*?(?:<\/script\s*>|$)/gi,
    "",
  );

/** What the editor can tell before saving (the API checks it again). A text
 *  not changed since `saved` may keep a `{{x}}` older than the variables. */
export function validateTemplate(
  draft: TemplateDraft,
  saved: TemplateDraft = EMPTY_TEMPLATE,
): TemplateErrors {
  const { subject, html, text } = changedInput(draft, saved);
  const refusal = emailTemplateRefusal({
    subject,
    html: html === undefined ? undefined : withoutHidden(html),
    text,
  });
  const errors: TemplateErrors = refusal ? variableErrors(refusal) : {};
  const required = { key: "editor.errors.required" };
  if (!draft.name.trim()) errors.name = required;
  if (!draft.subject.trim()) errors.subject = required;
  const body = bodyFieldOf(draft);
  if (!draft[body].trim()) errors[body] = required;
  else if (body === "text" && draft.text.length > EMAIL_TEMPLATE_LIMITS.text) {
    errors.text = { key: "editor.errors.textTooLong" };
  } else if (
    body === "html" &&
    htmlBytes(draft.html) > EMAIL_TEMPLATE_LIMITS.htmlBytes
  ) {
    errors.html = { key: "editor.errors.htmlTooBig" };
  }
  return errors;
}

/** What the API takes: the name and the subject trimmed, and the body of the
 *  format as it is. */
export function templateInput(draft: TemplateDraft): CreateEmailTemplateInput {
  const fields = { name: draft.name.trim(), subject: draft.subject.trim() };
  return draft.format === "TEXT"
    ? { ...fields, text: draft.text }
    : { ...fields, html: draft.html };
}

/** Only what changed since `saved`: what an edit sends. */
export function changedInput(
  draft: TemplateDraft,
  saved: TemplateDraft,
): UpdateEmailTemplateInput {
  const input = templateInput(draft);
  const body = bodyFieldOf(draft);
  return {
    ...(draft.name === saved.name ? {} : { name: input.name }),
    ...(draft.subject === saved.subject ? {} : { subject: input.subject }),
    ...(draft[body] === saved[body] ? {} : { [body]: draft[body] }),
  };
}

export const isSameDraft = (a: TemplateDraft, b: TemplateDraft) =>
  (Object.keys(a) as (keyof TemplateDraft)[]).every(
    (field) => a[field] === b[field],
  );

/** What the API refused, on its field, or `null` when the refusal is not
 *  about the subject or the body (a toast says it). */
export function templateFailure(error: unknown): TemplateErrors | null {
  if (!(error instanceof AppError)) return null;
  if (error.code === ErrorCodes.EMAIL_TEMPLATE_VARIABLE_REFUSED) {
    return variableErrors(error.details as EmailTemplateVariableRefusedDetails);
  }
  if (error.code !== ErrorCodes.EMAIL_TEMPLATE_HTML_REFUSED) return null;
  const reason = (error.details as { reason?: unknown } | undefined)?.reason;
  const known = EMAIL_TEMPLATE_HTML_REFUSALS.includes(
    reason as EmailTemplateHtmlRefusal,
  );
  return {
    html: { key: `editor.errors.refused.${known ? String(reason) : "other"}` },
  };
}

/** Filters templates by name or subject. */
export function searchTemplates<
  T extends Pick<EmailTemplate, "name" | "subject" | "id">,
>(templates: T[], search: string) {
  const term = search.trim().toLocaleLowerCase();
  if (!term) return templates;
  return templates.filter(
    (template) =>
      template.name.toLocaleLowerCase().includes(term) ||
      template.subject.toLocaleLowerCase().includes(term),
  );
}
