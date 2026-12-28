/**
 * The HTML the ready-made e-mails are made of: tables and inline styles, 600px
 * wide, in one column that also fits a phone. The code is indented, since the
 * person edits it, and written so that the e-mail sanitizer keeps every byte.
 */

const FONT = "font-family:Arial,Helvetica,sans-serif";
const INK = "#111827";
const BODY = `${FONT};font-size:16px;line-height:24px;color:#374151`;
const SMALL = `${FONT};font-size:13px;line-height:20px;color:#6b7280`;
/** Only the buttons and the highlights have it: replacing it in the HTML
 *  gives the e-mail the color of the brand. */
const ACCENT = "#1f2a44";
const SOFT = "#f3f4f6";

/** The contact's first name; the fallback keeps the sentence right for a
 *  contact with no name. */
export const firstName = (fallback: string): string =>
  `{{contato.primeiro_nome | "${fallback}"}}`;

const GREETING = `Oi, ${firstName("tudo bem")}.`;

const escaped = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** An element with its children one level in; `open` is its tag with the
 *  attributes. */
const el = (open: string, ...children: string[]): string =>
  [
    `<${open}>`,
    ...children.flatMap((child) =>
      child.split("\n").map((line) => `  ${line}`),
    ),
    `</${open.split(" ", 1).join("")}>`,
  ].join("\n");

const line = (tag: string, style: string, text: string): string =>
  `<${tag} style="${style}">${escaped(text)}</${tag}>`;

const table = (attributes: string, ...rows: string[]): string =>
  el(
    `table role="presentation" cellpadding="0" cellspacing="0" border="0"${attributes}`,
    el("tbody", ...rows),
  );

const row = (style: string, ...children: string[]): string =>
  el("tr", el(`td style="${style}"`, ...children));

const paragraphs = (texts: string[]): string[] =>
  texts.map((text) => line("p", "margin:0 0 16px", text));

const body = (...children: string[]): string =>
  row(`padding:8px 32px;${BODY}`, ...children);

const heading = (title: string, eyebrow?: string): string =>
  row(
    `padding:32px 32px 8px;${FONT}`,
    ...(eyebrow
      ? [
          line(
            "p",
            `margin:0 0 8px;font-size:13px;line-height:20px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${ACCENT}`,
            eyebrow,
          ),
        ]
      : []),
    line("h1", `margin:0;font-size:26px;line-height:34px;color:${INK}`, title),
  );

export interface EmailButton {
  label: string;
  /** What to put in the address, between square brackets. */
  link: string;
}

const button = ({ label, link }: EmailButton): string =>
  row(
    "padding:8px 32px 16px",
    table(
      "",
      el(
        "tr",
        el(
          `td align="center" bgcolor="${ACCENT}" style="border-radius:6px"`,
          `<a href="${link}" target="_blank" style="display:inline-block;padding:14px 28px;${FONT};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:6px">${escaped(label)}</a>`,
        ),
      ),
    ),
  );

const footer = (text: string): string =>
  row(`padding:16px 32px 32px;${SMALL}`, line("p", "margin:0", text));

/** Label and value, one per line: when, where, how much. */
const facts = (pairs: [label: string, value: string][]): string =>
  row(
    "padding:8px 32px 16px",
    table(
      ` width="100%" style="background-color:${SOFT};border-radius:6px"`,
      ...pairs.map(([label, value]) =>
        el(
          "tr",
          `<td width="96" valign="top" style="padding:10px 0 10px 16px;${SMALL}">${escaped(label)}</td>`,
          `<td valign="top" style="padding:10px 16px;${FONT};font-size:15px;line-height:20px;font-weight:bold;color:${INK}">${escaped(value)}</td>`,
        ),
      ),
    ),
  );

const page = (title: string, ...rows: string[]): string =>
  `<!DOCTYPE html><html lang="pt-BR">${el(
    "head",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escaped(title)}</title>`,
  )}
${el(
  `body style="margin:0;padding:0;background-color:${SOFT}"`,
  table(
    ` width="100%" style="background-color:${SOFT}"`,
    el(
      "tr",
      el(
        'td align="center" style="padding:24px 12px"',
        table(
          ' width="100%" style="max-width:600px;background-color:#ffffff;border-radius:8px"',
          ...rows,
        ),
      ),
    ),
  ),
)}</html>`;

interface Common {
  title: string;
  /** A paragraph each, after the greeting. */
  text: string[];
  button?: EmailButton;
  /** The conditions, or what to do when in doubt. */
  note?: string;
}

const optional = <Value>(
  value: Value | undefined,
  draw: (value: Value) => string,
): string[] => (value === undefined ? [] : [draw(value)]);

const SIGNATURE = "[Seu nome], [sua empresa]";

/** A letter from a person: a title, a few paragraphs, a signature. */
export const letter = (content: Common): string =>
  page(
    content.title,
    heading(content.title),
    body(...paragraphs([GREETING, ...content.text])),
    ...optional(content.button, button),
    row(
      `padding:8px 32px ${content.note ? "0" : "32px"};${BODY}`,
      line("p", "margin:0", SIGNATURE),
    ),
    ...optional(content.note, footer),
  );

/** One thing on offer and one button. */
export const offer = (
  content: Common & { eyebrow: string; price?: [before: string, now: string] },
): string =>
  page(
    content.title,
    heading(content.title, content.eyebrow),
    body(...paragraphs(content.text)),
    ...optional(content.price, ([before, now]) =>
      row(
        `padding:0 32px 16px;${FONT}`,
        line(
          "p",
          "margin:0;font-size:15px;line-height:22px;color:#6b7280;text-decoration:line-through",
          before,
        ),
        line(
          "p",
          `margin:0;font-size:28px;line-height:36px;font-weight:bold;color:${ACCENT}`,
          now,
        ),
      ),
    ),
    ...optional(content.button, button),
    footer(content.note ?? SIGNATURE),
  );

/** Several products side by side with their photos. */
export const showcase = (
  content: Common & {
    eyebrow?: string;
    items: [name: string, text: string, price?: string][];
  },
): string =>
  page(
    content.title,
    heading(content.title, content.eyebrow),
    body(...paragraphs(content.text)),
    ...content.items.map(([name, text, price]) =>
      row(
        "padding:0 32px 16px",
        table(
          ' width="100%"',
          el(
            "tr",
            `<td width="104" height="104" align="center" bgcolor="#e5e7eb" style="border-radius:6px;${SMALL}">[foto]</td>`,
            el(
              `td valign="middle" style="padding:0 0 0 16px;${FONT}"`,
              line(
                "p",
                `margin:0 0 4px;font-size:16px;line-height:22px;font-weight:bold;color:${INK}`,
                name,
              ),
              line(
                "p",
                "margin:0;font-size:14px;line-height:20px;color:#4b5563",
                text,
              ),
              ...optional(price, (value) =>
                line(
                  "p",
                  `margin:4px 0 0;font-size:16px;line-height:22px;font-weight:bold;color:${ACCENT}`,
                  value,
                ),
              ),
            ),
          ),
        ),
      ),
    ),
    ...optional(content.button, button),
    footer(content.note ?? SIGNATURE),
  );

/** A code to use, easy to select and copy. */
export const coupon = (
  content: Common & { benefit: string; code: string },
): string =>
  page(
    content.title,
    heading(content.title),
    body(...paragraphs([GREETING, ...content.text])),
    row(
      "padding:0 32px 16px",
      table(
        ' width="100%"',
        el(
          "tr",
          el(
            `td align="center" style="padding:20px 16px;border:2px dashed ${ACCENT};border-radius:8px;${FONT}"`,
            line(
              "p",
              "margin:0 0 8px;font-size:15px;line-height:22px;color:#4b5563",
              content.benefit,
            ),
            line(
              "p",
              `margin:0;font-size:26px;line-height:34px;font-weight:bold;letter-spacing:2px;color:${ACCENT}`,
              content.code,
            ),
          ),
        ),
      ),
    ),
    ...optional(content.button, button),
    footer(content.note ?? SIGNATURE),
  );

/** News in blocks: a title, a few lines and, when there is one, a link. */
export const bulletin = (
  content: Common & { blocks: [title: string, text: string, link?: string][] },
): string =>
  page(
    content.title,
    heading(content.title),
    body(...paragraphs(content.text)),
    ...content.blocks.map(([title, text, link]) =>
      row(
        `padding:16px 32px;border-top:1px solid #e5e7eb;${BODY}`,
        line(
          "h2",
          `margin:0 0 6px;font-size:18px;line-height:26px;color:${INK}`,
          title,
        ),
        line("p", "margin:0", text),
        ...optional(
          link,
          (address) =>
            `<p style="margin:8px 0 0"><a href="${address}" target="_blank" style="color:${ACCENT};font-weight:bold">Ler mais</a></p>`,
        ),
      ),
    ),
    ...optional(content.button, button),
    footer(content.note ?? SIGNATURE),
  );

/** When, where and a button to say yes. */
export const invitation = (
  content: Common & {
    eyebrow: string;
    facts: [label: string, value: string][];
  },
): string =>
  page(
    content.title,
    heading(content.title, content.eyebrow),
    body(...paragraphs(content.text)),
    facts(content.facts),
    ...optional(content.button, button),
    footer(content.note ?? SIGNATURE),
  );

/** A story in steps, with its result in evidence. */
export const story = (
  content: Common & {
    steps: [title: string, text: string][];
    result: [value: string, text: string];
  },
): string =>
  page(
    content.title,
    heading(content.title),
    body(...paragraphs(content.text)),
    ...content.steps.map(([title, text]) =>
      row(
        `padding:0 32px 16px;${BODY}`,
        line("h2", `margin:0 0 4px;font-size:16px;color:${INK}`, title),
        line("p", "margin:0", text),
      ),
    ),
    row(
      "padding:0 32px 16px",
      table(
        ' width="100%"',
        el(
          "tr",
          el(
            `td align="center" bgcolor="${ACCENT}" style="padding:24px 16px;border-radius:8px;${FONT}"`,
            line(
              "p",
              "margin:0 0 4px;font-size:28px;line-height:36px;font-weight:bold;color:#ffffff",
              content.result[0],
            ),
            line(
              "p",
              "margin:0;font-size:15px;line-height:22px;color:#e5e7eb",
              content.result[1],
            ),
          ),
        ),
      ),
    ),
    ...optional(content.button, button),
    footer(content.note ?? SIGNATURE),
  );

/** What the person needs to know or answer, straight to it. */
export const notice = (
  content: Common & {
    facts?: [label: string, value: string][];
    /** Answers in one click, side by side. Each has an address of its own,
     *  `[link da nota 7]`: with a single one the answer would be lost. */
    scale?: { answers: string[]; link: string; ends?: [string, string] };
  },
): string =>
  page(
    content.title,
    heading(content.title),
    body(...paragraphs([GREETING, ...content.text])),
    ...optional(content.facts, facts),
    ...optional(content.scale, ({ answers, link, ends }) =>
      row(
        "padding:0 32px 16px",
        table(
          ' width="100%" style="table-layout:fixed"',
          el(
            "tr",
            ...answers.map(
              (answer) =>
                `<td align="center" style="padding:0 2px"><a href="[${link} ${escaped(answer)}]" target="_blank" style="display:block;padding:10px 0;${FONT};font-size:14px;line-height:20px;font-weight:bold;color:${INK};background-color:${SOFT};text-decoration:none;border-radius:6px">${escaped(answer)}</a></td>`,
            ),
          ),
        ),
        ...optional(ends, ([low, high]) =>
          table(
            ' width="100%"',
            el(
              "tr",
              `<td align="left" style="padding:8px 2px 0;${SMALL}">${escaped(low)}</td>`,
              `<td align="right" style="padding:8px 2px 0;${SMALL}">${escaped(high)}</td>`,
            ),
          ),
        ),
      ),
    ),
    ...optional(content.button, button),
    footer(content.note ?? SIGNATURE),
  );
