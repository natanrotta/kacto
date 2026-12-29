import { extname } from "node:path";
import { fromBufferPromise } from "yauzl";
import {
  KNOWLEDGE_FORMATS,
  KNOWLEDGE_MAX_BYTES,
  type KnowledgeFormat,
} from "@kacto/shared-types";
import { BadRequestError, ErrorCodes } from "@shared/error";
import type { Original } from "../domain/repository/knowledge-repository.interface";

export const formatOf = (name: string) =>
  extname(name).slice(1).toLowerCase() as KnowledgeFormat;

async function isWordArchive(bytes: Buffer) {
  try {
    const zip = await fromBufferPromise(bytes, { lazyEntries: true });
    try {
      if (zip.entryCount > 2000) return false;
      let size = 0,
        word = false,
        types = false;
      for await (const entry of zip.eachEntry()) {
        size += entry.uncompressedSize;
        if (
          size > 40 * 1024 * 1024 ||
          entry.isEncrypted() ||
          /^(xl|ppt)\//i.test(entry.fileName)
        )
          return false;
        if (entry.fileName === "word/document.xml") word = true;
        if (entry.fileName === "[Content_Types].xml") types = true;
      }
      return word && types;
    } finally {
      zip.close();
    }
  } catch {
    return false;
  }
}

async function validBytes(format: KnowledgeFormat, bytes: Buffer) {
  switch (format) {
    case "pdf":
      return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
    case "docx":
      return isWordArchive(bytes);
    case "doc":
      return (
        bytes.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1" &&
        bytes.includes(Buffer.from("WordDocument\0", "utf16le")) &&
        !bytes.includes(Buffer.from("Workbook\0", "utf16le"))
      );
    case "md":
    case "txt":
      try {
        const text = new TextDecoder("utf-8", { fatal: true })
          .decode(bytes)
          .trim();
        return (
          !!text &&
          !/[\p{Cc}]/u.test(text.replace(/[\t\r\n\f]/g, "")) &&
          !/^(?:%PDF-|(?:<\?xml[^>]*>\s*)?<svg\b)/i.test(text)
        );
      } catch {
        return false;
      }
  }
}

export async function validateFile(file: Original & { mime: string }) {
  const format = formatOf(file.name);
  if (file.bytes.length > KNOWLEDGE_MAX_BYTES)
    throw new BadRequestError(
      "File too large",
      undefined,
      ErrorCodes.FILE_TOO_LARGE,
    );
  if (
    !file.bytes.length ||
    file.name.length > 255 ||
    /[\p{Cc}\\/]/u.test(file.name) ||
    !Object.hasOwn(KNOWLEDGE_FORMATS, format) ||
    ![
      KNOWLEDGE_FORMATS[format],
      "application/octet-stream",
      ...(format === "md" ? ["text/plain", "text/x-markdown"] : []),
    ].includes(file.mime) ||
    !(await validBytes(format, file.bytes))
  )
    throw new BadRequestError(
      "Invalid document",
      undefined,
      ErrorCodes.FILE_INVALID_TYPE,
    );
}
