import { MAX_MAPPED_COLUMNS } from "../domain/value-object/import-limits";
import { isUtf8 } from "node:buffer";
import { detectDelimiter, parseCsv } from "@shared/util/csv";
import type {
  ImportLayout,
  IContactImportsRepository,
} from "../domain/repository/contact-imports-repository.interface";
import { uniqueHeaders } from "./contact-import-file";
import { CONTACT_IMPORT_MAX_ROWS } from "@pingo/shared-types";

export const IMPORT_BATCH_ROWS = 100;

/** CSV control characters are single ASCII bytes in both supported encodings.
 * Escaped quote pairs toggle twice, so a newline inside a field stays inside. */
function* records(file: Uint8Array) {
  let quoted = false,
    start = 0;
  for (let i = 0; i < file.length; i++) {
    const byte = file[i];
    if (byte === 34) quoted = !quoted;
    if (!quoted && (byte === 10 || byte === 13)) {
      yield { start, bytes: file.subarray(start, i) };
      if (byte === 13 && file[i + 1] === 10) i++;
      start = i + 1;
    }
  }
  if (start < file.length) yield { start, bytes: file.subarray(start) };
}

const aligned = (headers: string[], cells: string[]) =>
  headers.map((_, i) => (cells[i] ?? "").trim());

export function indexImport(file: Uint8Array, previewSize: number) {
  const layout: ImportLayout = {
    version: 1,
    batchSize: IMPORT_BATCH_ROWS,
    encoding: isUtf8(file) ? "utf-8" : "windows-1252",
    delimiter: ",",
    headers: [],
    offsets: [],
  };
  const decoder = new TextDecoder(layout.encoding);
  const previewRows: string[][] = [];
  let totalRows = 0;
  for (const { start, bytes } of records(file)) {
    const text = decoder.decode(bytes);
    if (!layout.headers.length) layout.delimiter = detectDelimiter(text);
    const [row] = parseCsv(text, layout.delimiter, MAX_MAPPED_COLUMNS);
    if (!row) continue;
    if (!layout.headers.length) {
      layout.headers = uniqueHeaders(row);
      continue;
    }
    if (totalRows % IMPORT_BATCH_ROWS === 0) layout.offsets.push(start);
    if (totalRows < previewSize) previewRows.push(aligned(layout.headers, row));
    totalRows++;
    if (totalRows > CONTACT_IMPORT_MAX_ROWS) break;
  }
  layout.offsets.push(file.length);
  return { layout, previewRows, totalRows };
}

/** Old uploads lack the index. Keep them resumable through the rollout. */
export async function openImport(
  imports: IContactImportsRepository,
  accountId: string,
  id: string,
) {
  let layout = await imports.layout(accountId, id);
  let legacy: Uint8Array | null = null;
  if (!layout) {
    legacy = await imports.findFile(accountId, id);
    if (!legacy) return null;
    layout = indexImport(legacy, 0).layout;
  }
  const { offsets, headers, encoding, delimiter, batchSize } = layout;
  if (
    layout.version !== 1 ||
    !Number.isSafeInteger(batchSize) ||
    batchSize <= 0 ||
    batchSize > IMPORT_BATCH_ROWS
  )
    return null;
  return {
    headers,
    batches: offsets.length - 1,
    async read(from: number) {
      const index = Math.floor(from / batchSize);
      const start = offsets[index],
        end = offsets[index + 1];
      if (start === undefined || end === undefined) return [];
      const bytes = legacy
        ? legacy.subarray(start, end)
        : await imports.findFile(accountId, id, { start, end });
      if (!bytes) return [];
      return parseCsv(
        new TextDecoder(encoding).decode(bytes),
        delimiter,
        MAX_MAPPED_COLUMNS,
      )
        .slice(from % batchSize)
        .map((row) => aligned(headers, row));
    },
  };
}
