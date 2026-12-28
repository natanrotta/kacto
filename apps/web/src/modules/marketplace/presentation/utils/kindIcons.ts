import type { MarketplaceKind } from "@pingo/shared-types";
import {
  FiKanban,
  FiListOrdered,
  FiMail,
  FiTag,
  FiXCircle,
  type IconType,
} from "@/shared/components/icons";

export const KIND_ICONS: Record<MarketplaceKind, IconType> = {
  pipeline: FiKanban,
  customFields: FiListOrdered,
  lostReasons: FiXCircle,
  tags: FiTag,
  emails: FiMail,
};
