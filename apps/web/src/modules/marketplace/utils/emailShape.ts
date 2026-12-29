import type { EmailFormat } from "@kacto/shared-types";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";

/** A series, or a single e-mail in one of the formats. */
export type EmailShape = "series" | EmailFormat;

export const EMAIL_SHAPES: EmailShape[] = ["series", "TEXT", "HTML"];

/** `undefined`: the model is not of e-mails. */
export function emailShapeOf({
  kind,
  emails = [],
}: Pick<MarketplaceModel, "kind" | "emails">): EmailShape | undefined {
  if (kind !== "emails") return undefined;
  return emails.length > 1 ? "series" : emails[0]?.format;
}
