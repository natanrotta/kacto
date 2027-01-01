import { useContext, type ReactNode } from "react";
import { FeatureContext } from "@/core/access/FeatureContext";
import { Box, Link, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { partPath } from "@/modules/marketplace/utils/partPath";
import { CopyField } from "@/design-system/forms/CopyField";
import { agentMcpUrl } from "@/modules/ai-actions";

interface AgentNextStepsProps {
  /** The agents just made. */
  agents: Extract<MarketplacePart, { type: "agent" }>[];
}

const namesOf = (agents: AgentNextStepsProps["agents"]): string =>
  agents.map(({ label }) => label).join(", ");

/** What is left for the agents to work: nothing here thinks for them, and
 *  their queues start paused. */
export function AgentNextSteps({ agents }: AgentNextStepsProps) {
  const { t } = useTranslation("marketplace");
  const features = useContext(FeatureContext);
  const canConnect =
    features.includes("PUBLIC_API") && features.includes("MCP");
  const count = agents.length;
  const timed = agents.filter(({ isTimed }) => isTimed);
  const blank = agents.filter(({ hasBlanks }) => hasBlanks);
  const given = agents.filter(
    ({ hears, hearsUnassigned }) => hears.length > 0 && !hearsUnassigned,
  );
  return (
    <Stack
      as="section"
      gap="3"
      p="4"
      borderWidth="1px"
      borderColor="border.default"
      borderRadius="lg"
      data-cy="marketplace-next-steps"
    >
      <Text as="h3" textStyle="label" color="text.primary">
        {t("agents.next.title", { count })}
      </Text>
      <Stack as="ol" gap="4" listStyleType="decimal" ps="4">
        {canConnect && (
          <>
            <Step text={t("agents.next.copy", { count })}>
              <Stack gap="2" mt="2">
                {agents.map(({ key, label, agentKey }) =>
                  agentKey ? (
                    <CopyField
                      key={key}
                      label={count > 1 ? label : undefined}
                      copyLabel={t("agents.next.copyOne", { name: label })}
                      value={agentMcpUrl(agentKey)}
                    />
                  ) : null,
                )}
              </Stack>
            </Step>
            <Step text={t("agents.next.connect")}>
              <Link asChild fontSize="sm" color="text.link">
                <RouterLink to={ROUTE_PATHS.mcp}>
                  {t("agents.next.connectHow")}
                </RouterLink>
              </Link>
            </Step>
          </>
        )}
        {blank.length > 0 ? (
          <Step text={t("agents.next.fill", { names: namesOf(blank) })} />
        ) : null}
        <Step text={t("agents.next.resume", { count })}>
          <Stack gap="1" align="flex-start">
            {agents.map((agent) => (
              <Link key={agent.key} asChild fontSize="sm" color="text.link">
                <RouterLink to={partPath(agent) ?? ROUTE_PATHS.aiActions}>
                  {t("agents.next.open", { name: agent.label })}
                </RouterLink>
              </Link>
            ))}
          </Stack>
        </Step>
        {given.length > 0 ? (
          <Step
            text={t("agents.next.give", {
              count: given.length,
              names: namesOf(given),
            })}
          />
        ) : null}
        {timed.length > 0 ? (
          <Step
            text={t("agents.next.schedule", {
              count: timed.length,
              names: namesOf(timed),
            })}
          />
        ) : null}
      </Stack>
    </Stack>
  );
}

function Step({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <Box as="li" fontSize="sm" color="text.secondary">
      <Text>{text}</Text>
      {children}
    </Box>
  );
}
