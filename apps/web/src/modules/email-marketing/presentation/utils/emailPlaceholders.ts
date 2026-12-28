import type { EmailVariableTemplate } from "@pingo/shared-types";

/** A text between square brackets with a letter in it: `[seu produto]`. */
const PLACEHOLDER = /\[([^[\]]{1,80})\]/g;

const placeholdersIn = (text: string): string[] =>
  [...text.matchAll(PLACEHOLDER)]
    .map(([, inside = ""]) => inside.replace(/\s+/g, " ").trim())
    .filter((inside) => /\p{L}/u.test(inside));

/** What the reader of an HTML body sees or follows: its text and, when they
 *  are nothing but a placeholder, its addresses (`href="[link]"`). */
function readableOf(html: string): string[] {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const hidden of body.querySelectorAll("style, script, template"))
    hidden.remove();
  const addresses = [...body.querySelectorAll("[href], [src]")]
    .map((each) => each.getAttribute("href") ?? each.getAttribute("src") ?? "")
    .filter((address) => /^\s*\[[^[\]]*\]\s*$/.test(address));
  return [body.textContent ?? "", ...addresses];
}

/** What a ready-made e-mail left between square brackets to be replaced,
 *  each once, in the order it is read. */
export function emailPlaceholdersOf({
  subject,
  html,
  text,
}: EmailVariableTemplate): string[] {
  const texts = [subject, text ?? "", ...(html ? readableOf(html) : [])];
  return [...new Set(texts.flatMap(placeholdersIn))];
}
