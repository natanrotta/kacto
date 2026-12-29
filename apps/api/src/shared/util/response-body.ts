import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { readLimited } from "./read-limited";

const JSON_LIMIT = 4 * 1024 * 1024;
// Count decoded bytes, even for a compressed response or a missing length.
export async function responseBytes(response: Response, maxBytes: number) {
  if (!response.body) return Buffer.alloc(0);
  const body = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
  const result = await readLimited(body, maxBytes);
  if (!result) throw new RangeError("Provider response too large");
  return result;
}
export async function responseText(response: Response, maxBytes = JSON_LIMIT) {
  return (await responseBytes(response, maxBytes)).toString("utf8");
}
export async function responseJson(response: Response): Promise<unknown> {
  return JSON.parse(await responseText(response)) as unknown;
}
