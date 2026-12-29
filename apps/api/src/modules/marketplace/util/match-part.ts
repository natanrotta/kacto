import { CATALOG_BATCH } from "@shared/util/catalog-batch";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import { ConflictError, ErrorCodes } from "@shared/error";

const conflicts = {
  pipeline: ErrorCodes.PIPELINE_NAME_TAKEN,
  fieldTemplate: ErrorCodes.CUSTOM_FIELD_TEMPLATE_NAME_TAKEN,
  email: ErrorCodes.EMAIL_TEMPLATE_NAME_TAKEN,
  agent: ErrorCodes.AGENT_NAME_TAKEN,
};
const normalize = (name: string) => name.trim().normalize("NFC").toLowerCase();

/** Prefer a live record from this model, even if it was renamed after installation.
 * Otherwise reuse a matching catalog name. An explicit custom name must be free. */
export function matchPart<T extends { id: string; name: string }>(
  existing: T[],
  previous: AppliedPart[] | undefined,
  type: keyof typeof conflicts,
  key: string,
  name: string,
  chosen?: string,
) {
  const old = previous?.find((part) => part.type === type && part.key === key);
  const found =
    (old && existing.find(({ id }) => id === old.id)) ??
    existing.find((item) => normalize(item.name) === normalize(name));
  if (
    chosen &&
    normalize(chosen) !== normalize(found?.name ?? name) &&
    (found ||
      existing.some((item) => normalize(item.name) === normalize(chosen)))
  ) {
    throw new ConflictError("Name already in use", undefined, conflicts[type]);
  }
  return found;
}

/**
 * The catalog compares trimmed NFC names in JavaScript. Read the smallest
 * projection in ID order and retain at most one match per requested name
 * plus previously installed IDs. A later renamed installation wins.
 */
export async function matchingParts<T extends { id: string; name: string }>(
  read: (after?: string) => Promise<T[]>,
  parts: readonly { name: string }[],
  previous: AppliedPart[] | undefined,
  type: keyof typeof conflicts,
  chosen?: string,
  visit?: (item: T) => void,
): Promise<T[]> {
  async function* pages() {
    let after: string | undefined;
    for (;;) {
      const page = await read(after);
      yield page;
      if (page.length < CATALOG_BATCH) return;
      const last = page.at(-1)!.id;
      if (after && last <= after)
        throw new Error("Marketplace catalog did not advance");
      after = last;
    }
  }
  return matchingBatches(pages(), parts, previous, type, chosen, visit);
}

export async function matchingBatches<T extends { id: string; name: string }>(
  batches: AsyncIterable<T[]>,
  parts: readonly { name: string }[],
  previous: AppliedPart[] | undefined,
  type: keyof typeof conflicts,
  chosen?: string,
  visit?: (item: T) => void,
): Promise<T[]> {
  const names = new Set(parts.map((part) => normalize(part.name)));
  if (chosen) names.add(normalize(chosen));
  const ids = new Set(
    previous?.filter((part) => part.type === type).map((part) => part.id),
  );
  const matches: T[] = [];
  for await (const page of batches) {
    for (const item of page) {
      visit?.(item);
      if (names.delete(normalize(item.name)) || ids.has(item.id))
        matches.push(item);
    }
  }
  return matches;
}
