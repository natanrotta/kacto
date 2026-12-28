import { useTranslation } from "react-i18next";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";

export interface PartNoteProps {
  part: MarketplacePart;
  /** The pipelines that come with it, under the names they get. */
  pipelines: MarketplacePart[];
}
export function usePartNoteController({ part, pipelines }: PartNoteProps) {
  const { t } = useTranslation("marketplace");
  /** One the account already has may be another thing by now: its fields are
   *  not told. */
  const fieldsNote = ({
    isArchived,
    isNew,
    fields,
    record,
  }: Extract<MarketplacePart, { type: "fieldTemplate" }>) => {
    if (isArchived) return t("fields.archived");
    if (!isNew) return null;
    return `${t(`records.${record}`)}: ${fields.map(({ label }) => label).join(", ")}`;
  };
  return { part, pipelines, fieldsNote };
}
