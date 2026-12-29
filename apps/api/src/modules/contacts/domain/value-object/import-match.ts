import type { ImportMatch } from "../repository/contacts-repository.interface";
import { ConflictError } from "@shared/error";

/** A read made for a whole batch may have been overtaken by a manual edit. */
export class ImportMatchChanged extends ConflictError {}
export function checkImportMatch(current: ImportMatch, expected?: ImportMatch) {
  if (
    expected &&
    (current.name !== expected.name ||
      current.nameSource !== expected.nameSource ||
      current.email !== expected.email ||
      current.phone?.e164 !== expected.phone?.e164)
  )
    throw new ImportMatchChanged("Contact changed during import");
}

export function importIndex(rows: ImportMatch[]) {
  const emails = new Map<string, ImportMatch>();
  const phones = new Map<string, ImportMatch>();
  for (const row of rows) {
    if (row.email) emails.set(row.email, row);
    if (row.phone) phones.set(row.phone.e164, row);
  }
  return (email: string | null, phone: string | null) =>
    (email && emails.get(email)) || (phone && phones.get(phone)) || null;
}
