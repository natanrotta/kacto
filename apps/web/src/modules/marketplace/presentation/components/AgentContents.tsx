import { Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { useEventLabels } from "@/modules/marketplace/presentation/hooks/useEventLabels";

interface AgentContentsProps {
  model: MarketplaceModel;
}

/** A ready-made agent at a glance: what wakes it. */
export function AgentContents({
  model: { agents: [agent] = [] },
}: AgentContentsProps) {
  const { t } = useTranslation("marketplace");
  const labelsOf = useEventLabels();
  if (!agent) return null;
  return (
    <Text textStyle="caption" color="text.muted" lineClamp={2}>
      {agent.hears.length > 0
        ? t("agents.wakes", { events: labelsOf(agent.hears) })
        : t("agents.hearsNothing")}
    </Text>
  );
}
