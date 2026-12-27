// Runs in a short-lived process with a heap limit, no application secrets and
// no inherited logging. Broken documents must not hang the API event loop.
import type { KnowledgeFormat } from "@pingo/shared-types";

async function readPdf(bytes: Buffer) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: false,
    verbosity: 0,
  });
  const pdf = await task.promise;
  if (pdf.numPages > 500) return null;
  const pages: string[] = [];
  let length = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const { items } = await page.getTextContent();
    const text = items
      .map((item) =>
        "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
      )
      .join(" ");
    pages.push(text);
    length += text.length;
    page.cleanup();
    if (length > 500000) break;
  }
  return pages.join("\n\n");
}

async function extract({
  bytes,
  format,
}: {
  bytes: Buffer;
  format: KnowledgeFormat;
}) {
  if (format === "pdf") return readPdf(bytes);
  const { default: WordExtractor } = await import("word-extractor");
  const doc = await new WordExtractor().extract(bytes);
  return doc.getBody();
}

process.once("message", (input: Parameters<typeof extract>[0]) => {
  void extract(input).then(
    (text) => process.send?.(text?.slice(0, 500001) ?? null),
    () => process.send?.(null),
  );
});
