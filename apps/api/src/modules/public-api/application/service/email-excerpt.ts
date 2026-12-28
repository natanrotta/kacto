/** How much of an e-mail's text is shown. */
const EXCERPT_LENGTH = 600;

/** The words of an e-mail, to recognize it: no markup, and raw text as it is. */
export function excerptOf({
  html,
  text: raw,
}: {
  html?: string | null | undefined;
  text?: string | null | undefined;
}): string | null {
  if (html === undefined && raw === undefined) return null;
  const words =
    raw?.trim() ??
    (html ?? "")
      .replace(/<(style|script|head)\b[\s\S]*?<\/\1\s*>/giu, " ")
      .replace(/<[^>]*>/gu, " ")
      .replace(/&nbsp;/giu, " ")
      .replace(/\s+/gu, " ")
      .trim();
  return words.length > EXCERPT_LENGTH
    ? `${words.slice(0, EXCERPT_LENGTH)}…`
    : words;
}
