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
