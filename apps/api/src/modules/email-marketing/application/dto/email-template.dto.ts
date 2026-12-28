import { z } from "zod";
import { EMAIL_TEMPLATE_LIMITS } from "@pingo/shared-types";

/** The subject is a header sent as it is: one line, no control character
 *  and no mark that reorders text (bidi). */
const plainLine =
  // eslint-disable-next-line no-control-regex -- refusing them is the point
  /^[^\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]*$/;

const htmlField = z
  .string()
  .min(1)
  .refine(
    (value) =>
      Buffer.byteLength(value, "utf8") <= EMAIL_TEMPLATE_LIMITS.htmlBytes,
    { message: "The HTML is larger than 512 KB" },
  );

/** Raw text as it goes out: one kind of line break, and no control character
 *  but the line break and the tab (a paste from Word brings them). */
const textField = z
  .string()
  .transform((value) =>
    value
      .replace(/\r\n?/g, "\n")
      // eslint-disable-next-line no-control-regex -- taking them out is the point
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, ""),
  )
  .pipe(z.string().min(1).max(EMAIL_TEMPLATE_LIMITS.text).regex(/\S/));

export const emailTemplateNameField = z
  .string()
  .trim()
  .min(1)
  .max(EMAIL_TEMPLATE_LIMITS.name);

const fields = {
  name: emailTemplateNameField,
  subject: z
    .string()
    .trim()
    .min(1)
    .max(EMAIL_TEMPLATE_LIMITS.subject)
    .regex(plainLine),
};

/** The body asked for is the format: `html` or `text`, never both. */
export const CreateEmailTemplateDTOSchema = z
  .object({
    ...fields,
    html: htmlField.optional(),
    text: textField.optional(),
  })
  .strict()
  .transform(({ html, text, ...rest }, context) => {
    if (html !== undefined && text === undefined) {
      return { ...rest, format: "HTML" as const, html, text: null };
    }
    if (text !== undefined && html === undefined) {
      return { ...rest, format: "TEXT" as const, html: null, text };
    }
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["html"],
      message: "Send the body as html or as text, one of them",
    });
    return z.NEVER;
  });

export type CreateEmailTemplateDTO = z.infer<
  typeof CreateEmailTemplateDTOSchema
>;

/** What an edit may change, before its own checks (the MCP adds the id). */
export const EmailTemplateChangesSchema = z
  .object({
    name: fields.name.optional(),
    subject: fields.subject.optional(),
    html: htmlField.optional(),
    text: textField.optional(),
  })
  .strict();

export const UpdateEmailTemplateDTOSchema = EmailTemplateChangesSchema.refine(
  (body) => Object.values(body).some((value) => value !== undefined),
  { message: "Nothing to change" },
);

export type UpdateEmailTemplateDTO = z.infer<
  typeof UpdateEmailTemplateDTOSchema
>;
