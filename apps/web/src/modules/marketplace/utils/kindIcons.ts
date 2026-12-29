import type { MarketplaceKind } from "@kacto/shared-types";
import {
  FiBot,
  FiKanban,
  FiListOrdered,
  FiMail,
  FiPackage,
  FiTag,
  FiXCircle,
  type IconType,
} from "@/design-system/foundations/icons";

export const KIND_ICONS: Record<MarketplaceKind, IconType> = {
  kits: FiPackage,
  pipeline: FiKanban,
  customFields: FiListOrdered,
  lostReasons: FiXCircle,
  tags: FiTag,
  emails: FiMail,
  agents: FiBot,
};
