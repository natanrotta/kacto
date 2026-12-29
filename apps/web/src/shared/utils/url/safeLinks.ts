/** Only an `http(s)` link is ever opened: anything else in a message is data. */
export function safeHref(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

/** A file's address as the caller gave it (`mediaSrc`, `previewSrc`): a path
 *  of the app (`/api/media/…`), an `http(s)` URL or a `blob:` of the page.
 *  Anything else (`javascript:`, `data:`) never reaches a `src` or an `href`. */
export function safeMediaSrc(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (/^\/(?![/\\])/.test(url)) return url;
  try {
    const parsed = new URL(url);
    return ["https:", "http:", "blob:"].includes(parsed.protocol)
      ? parsed.href
      : undefined;
  } catch {
    return undefined;
  }
}
