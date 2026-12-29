import { Flex, Text } from "@chakra-ui/react";

import { isCustomTarget } from "@/modules/pipeline/utils/webhookFields";

import { GlyphTile } from "@/modules/pipeline/components/WebhookParts";
import { useWebhookFieldLabelController } from "@/modules/pipeline/hooks/useWebhookFieldLabelController";
import type { WebhookFieldLabelProps } from "@/modules/pipeline/hooks/useWebhookFieldLabelController";

/** The field a line fills: its glyph, its name and, of a custom one, whose it
 *  is and its model. */
export function WebhookFieldLabel(props: WebhookFieldLabelProps) {
  const { target, isPlain, t, found, icon, name } =
    useWebhookFieldLabelController(props);

  return (
    <Flex align="center" gap="2" minW={0}>
      <GlyphTile icon={icon} isMuted={isCustomTarget(target) && !found} />
      <Text
        flexShrink={found && !isPlain ? 1 : undefined}
        fontSize="sm"
        fontWeight="medium"
        color="text.primary"
        truncate
      >
        {name}
      </Text>
      {isCustomTarget(target) && found && !isPlain ? (
        <Text fontSize="xs" color="text.muted" truncate minW={0}>
          {t(`webhooks.records.${target.kind}`)} · {found.template.name}
        </Text>
      ) : null}
    </Flex>
  );
}
