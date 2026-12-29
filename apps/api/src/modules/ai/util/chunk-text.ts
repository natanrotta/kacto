// About 800 tokens per passage with a 100-token overlap. Prefer complete
// paragraphs, lines and sentences. Slice by code point, never half an emoji.
export function chunkText(text: string): string[] {
  const chars = Array.from(text);
  const parts: string[] = [];
  for (let start = 0; start < chars.length;) {
    const window = chars.slice(start, start + 2800);
    let length = window.length;
    if (start + length < chars.length) {
      const value = window.join("");
      for (const boundary of ["\n\n", "\n", ". ", " "]) {
        const end = value.lastIndexOf(boundary);
        if (end < 0) continue;
        const size = Array.from(value.slice(0, end + boundary.length)).length;
        if (size >= 1600) {
          length = size;
          break;
        }
      }
    }
    const part = window.slice(0, length).join("").trim();
    if (part) parts.push(part);
    if (start + length >= chars.length) break;
    start += length - 350;
  }
  return parts;
}
