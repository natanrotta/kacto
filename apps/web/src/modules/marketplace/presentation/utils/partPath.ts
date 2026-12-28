import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { agentPath } from "@/modules/ai-actions";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { templatePath } from "@/modules/custom-fields";
import { emailTemplatePath } from "@/modules/email-marketing";
import { pipelinePath } from "@/modules/pipeline";

/** Where a piece is in the app once it is in the account. */
export function partPath({
  type,
  id,
}: Pick<MarketplacePart, "id" | "type">): string | null {
  if (id === undefined) return null;
  switch (type) {
    case "pipeline":
      return pipelinePath(id);
    case "fieldTemplate":
      return templatePath(id);
    case "tag":
      return ROUTE_PATHS.contactTags;
    case "email":
      return emailTemplatePath(id);
    case "agent":
      return agentPath(id);
    case "lostReason":
      return null;
  }
}
