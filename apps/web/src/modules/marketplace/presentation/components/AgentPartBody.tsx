import { useContext, useId, useState } from "react";
import { Box, Button, Stack, Text } from "@chakra-ui/react";
import {
  accountEventKind,
  AI_ACTION_KINDS,
  AI_ACTION_MODES,
} from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { FeatureContext } from "@/core/access/FeatureContext";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { useEventLabels } from "@/modules/marketplace/presentation/hooks/useEventLabels";
import { Notice } from "@/shared/components/ui/Notice";

interface AgentPartBodyProps {
  part: Extract<MarketplacePart, { type: "agent" }>;
  /** In a kit, the pipelines of it the agent follows, by the names they get;
   *  empty when they were left out. */
  followed?: string[];
}

/** A ready-made agent before it is applied: what it does by itself, what it
 *  asks a person, what it never does, what wakes it and the text it works
 *  by. */
export function AgentPartBody({ part, followed = [] }: AgentPartBodyProps) {
  const { t } = useTranslation(["marketplace", "aiActions", "settings"]);
  const labelsOf = useEventLabels();
  const features = useContext(FeatureContext);
  const [isOpen, setOpen] = useState(false);
  const textId = useId();
  const { hears, hearsUnassigned, isTimed, hasBlanks, needs, setup } = part;
  if (!setup) return null;
  const { policy, instructions } = setup;
  const missing = needs.filter((feature) => !features.includes(feature));
  const isReadOnly = AI_ACTION_KINDS.every(
    ({ key }) => policy[key] === "blocked",
  );
  const rules = AI_ACTION_MODES.map((mode) => ({
    mode,
    kinds: AI_ACTION_KINDS.filter(({ key }) => policy[key] === mode)
      .map(({ key }) => t(`aiActions:kinds.${key}.label`))
      .join(", "),
  })).filter(({ kinds }) => kinds !== "");
  const heardOf = () => {
    if (!hearsUnassigned) return t("agents.given");
    if (!part.follows) return t("agents.unassigned");
    const deals =
      followed.length > 0
        ? t("agents.follows", { pipelines: followed.join(", ") })
        : t("agents.followsAll");
    // A chat is of a device, not of a pipeline.
    return hears.some((type) => accountEventKind(type) === "chat")
      ? `${deals} ${t("agents.andChats")}`
      : deals;
  };
  return (
    <Stack gap="4" data-cy="marketplace-agent">
      {missing.length > 0 ? (
        <Notice tone="warning">
          {t("agents.missing", {
            count: missing.length,
            features: missing
              .map((feature) => t(`settings:features.${feature}`))
              .join(", "),
          })}
        </Notice>
      ) : null}
      {isTimed ? <Notice tone="info">{t("agents.timed")}</Notice> : null}
      {hasBlanks ? <Notice tone="info">{t("agents.blanks")}</Notice> : null}
      <Fact title={t("agents.hears")}>
        {hears.length > 0
          ? `${labelsOf(hears)}. ${heardOf()}`
          : t("agents.hearsNothing")}
      </Fact>
      {isReadOnly ? (
        <Fact title={t("agents.modes.direct")}>{t("agents.readOnly")}</Fact>
      ) : (
        rules.map(({ mode, kinds }) => (
          <Fact key={mode} title={t(`agents.modes.${mode}`)}>
            {kinds}
          </Fact>
        ))
      )}
      <Box>
        <Button
          size="xs"
          variant="outline"
          aria-expanded={isOpen}
          aria-controls={isOpen ? textId : undefined}
          onClick={() => setOpen(!isOpen)}
          data-cy="marketplace-agent-instructions"
        >
          {t(isOpen ? "agents.hideText" : "agents.seeText")}
        </Button>
        {isOpen ? (
          <Text
            id={textId}
            mt="2"
            p="3"
            bg="bg.sunken"
            borderRadius="md"
            fontSize="sm"
            color="text.secondary"
            whiteSpace="pre-wrap"
          >
            {instructions}
          </Text>
        ) : null}
      </Box>
    </Stack>
  );
}

function Fact({ title, children }: { title: string; children: string }) {
  return (
    <Stack gap="0.5">
      <Text textStyle="caption" fontWeight="600" color="text.primary">
        {title}
      </Text>
      <Text fontSize="sm" color="text.secondary">
        {children}
      </Text>
    </Stack>
  );
}
