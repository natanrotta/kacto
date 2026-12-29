import { z } from "zod";
import { BadRequestError } from "@shared/error";
export function position(value: string): [string, string, string] {
  try {
    const field = z.string().min(1).max(512);
    return z
      .tuple([field, field, field])
      .parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch {
    throw new BadRequestError("Invalid template cursor");
  }
}

export function encodePosition(last: {
  name: string;
  language: string;
  id: string;
}) {
  return Buffer.from(
    JSON.stringify([last.name, last.language, last.id]),
  ).toString("base64url");
}
