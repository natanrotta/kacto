import { Fragment } from "react";
import { Box, chakra, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { TagChip, tagColorToken } from "@/modules/contacts";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { AgentContents } from "./AgentContents";
import { EmailContents } from "./EmailContents";

interface ModelContentsProps {
  model: MarketplaceModel;
}

/** What is inside a model, at a glance. */
export function ModelContents({ model }: ModelContentsProps) {
  const { t } = useTranslation("marketplace");
  const {
    kind,
    pipelines = [],
    fieldTemplates = [],
    lostReasons = [],
    tags = [],
    emails = [],
    agents = [],
  } = model;
  const stages = pipelines[0]?.stages ?? [];
  if (kind === "emails") return <EmailContents model={model} />;
  if (kind === "agents") return <AgentContents model={model} />;
  if (kind === "tags")
    return (
      <Flex gap="1.5" wrap="wrap">
        {tags.map(({ label, color }) => (
          <TagChip key={label} label={label} color={color} />
        ))}
      </Flex>
    );
  if (kind === "customFields" || kind === "lostReasons")
    return (
      <Text textStyle="caption" color="text.muted" lineClamp={2}>
        {[
          ...fieldTemplates.flatMap(({ fields }) =>
            fields.map(({ label }) => label),
          ),
          ...lostReasons,
        ].join(", ")}
      </Text>
    );
  const inside = [
    ["card.fieldTemplates", fieldTemplates.length],
    ["card.lostReasons", lostReasons.length],
    ["card.tags", tags.length],
    ["card.emails", emails.length],
    ["card.agents", agents.length],
  ] as const;
  return (
    <>
      {kind === "kits" ? (
        <Text textStyle="caption" color="text.secondary" lineClamp={2}>
          {pipelines.map(({ name }) => name).join(" · ")}
        </Text>
      ) : (
        <Flex direction="column" gap="1.5" w="full">
          <Flex gap="0.5" aria-hidden>
            {stages.map(({ name, color }) => (
              <Box
                key={name}
                flex="1"
                h="1.5"
                borderRadius="full"
                bg={tagColorToken(color)}
              />
            ))}
          </Flex>
          <Text textStyle="caption" color="text.secondary" lineClamp={2}>
            {stages.map(({ name }) => name).join(" › ")}
          </Text>
        </Flex>
      )}
      <Text textStyle="caption" color="text.muted">
        {inside
          .filter(([, count]) => count > 0)
          .map(([label, count], index) => (
            <Fragment key={label}>
              {index > 0 ? " · " : null}
              {/* Never broken at the hyphen of "e-mails". */}
              <chakra.span whiteSpace="nowrap">
                {t(label, { count })}
              </chakra.span>
            </Fragment>
          ))}
      </Text>
    </>
  );
}
