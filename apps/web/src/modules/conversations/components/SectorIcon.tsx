import { Icon } from "@chakra-ui/react";
import { FiLayers } from "@/design-system/foundations/icons";
import { GroupTile } from "@/modules/pipeline";
import type { SectorRefDTO } from "@kacto/shared-types";

export function SectorIcon({
  sector,
  size = "sm",
}: {
  sector?: Pick<SectorRefDTO, "emoji" | "color"> | null;
  size?: "sm" | "md";
}) {
  return sector ? (
    <GroupTile group={sector} size={size} />
  ) : (
    <Icon boxSize="3.5" color="text.muted" aria-hidden>
      <FiLayers />
    </Icon>
  );
}
