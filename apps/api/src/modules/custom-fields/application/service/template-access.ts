import { ForbiddenError } from "@shared/error";
import type { ICustomFieldTemplatesRepository } from "../../domain/repository/custom-field-templates-repository.interface";
import { customTemplateNotFound } from "../../domain/value-object/custom-field-errors";

export function assertTargets(
  features: readonly string[] | undefined,
  data: { appliesToContacts: boolean; appliesToDeals: boolean },
) {
  if (!features) return;
  if (
    (data.appliesToContacts && !features.includes("CONTACTS")) ||
    (data.appliesToDeals && !features.includes("PIPELINE"))
  )
    throw new ForbiddenError();
}

// The shared catalogue is visible to either module. Editing defaults and
// hiding linked records require rights to every affected destination.
export async function assertTemplateAccess(
  repo: ICustomFieldTemplatesRepository,
  accountId: string,
  id: string,
  features?: readonly string[],
) {
  if (
    !features ||
    (features.includes("CONTACTS") && features.includes("PIPELINE"))
  )
    return;
  const [current] = await repo.findByIds(accountId, [id]);
  if (!current) throw customTemplateNotFound();
  assertTargets(features, current.toJSON());
  const links = await repo.usage(accountId, id);
  assertTargets(features, {
    appliesToContacts: links.contactCount > 0,
    appliesToDeals: links.dealCount > 0,
  });
}
