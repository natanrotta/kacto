import { phoneForms } from "@shared/util/phone-forms";

/**
 * Whether a token limited to `allowed` (phones as digits, or chat ids) may act
 * on somebody known by `identities`. An empty list means no limit.
 * A phone matches in any of its forms.
 */
export const isAllowedRecipient = (
  allowed: string[],
  identities: (string | null)[],
): boolean =>
  allowed.length === 0 ||
  identities.some(
    (id) =>
      id !== null && phoneForms(id).some((form) => allowed.includes(form)),
  );
