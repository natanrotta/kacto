import { Box } from "@chakra-ui/react";
import type { MarketplaceKind } from "@kacto/shared-types";
import kits from "@/assets/marketplace/kits.svg";
import pipeline from "@/assets/marketplace/pipeline.svg";
import agents from "@/assets/marketplace/agents.svg";
import emails from "@/assets/marketplace/emails.svg";
import tags from "@/assets/marketplace/tags.svg";
import lostReasons from "@/assets/marketplace/lostReasons.svg";
import customFields from "@/assets/marketplace/customFields.svg";

export const MODEL_MARKS = {
  kits,
  pipeline,
  agents,
  emails,
  tags,
  lostReasons,
  customFields,
} satisfies Record<MarketplaceKind, string>;
export function ModelIcon({
  kind,
  compact = false,
}: {
  kind: MarketplaceKind;
  compact?: boolean;
}) {
  return (
    <Box aria-hidden boxSize={compact ? "38px" : "46px"} flexShrink="0">
      <img src={MODEL_MARKS[kind]} alt="" width="100%" height="100%" />
    </Box>
  );
}
