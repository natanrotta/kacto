import type { MarketplaceKind } from "@pingo/shared-types";
import {
  FiKanban,
  FiTag,
  FiXCircle,
  type IconType,
} from "@/shared/components/icons";

export const KIND_ICONS: Record<MarketplaceKind, IconType> = {
  pipeline: FiKanban,
  lostReasons: FiXCircle,
  tags: FiTag,
};
