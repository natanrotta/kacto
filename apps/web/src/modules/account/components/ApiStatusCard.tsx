import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { memo } from "react";
import { Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { CopyButton } from "@/design-system/actions/CopyButton";
import type { ApiStatus } from "@/modules/account/application/queries/useApiStatus";

interface ApiStatusCardProps {
  url: string;
  section: "api" | "mcp";
  /** The last answer; kept while a new check runs. */
  status: ApiStatus | undefined;
  /** The last check failed: the API did not answer this browser. */
  isDown: boolean;
}

export const ApiStatusCard = memo(function ApiStatusCard({
  url,
  section,
  status,
  isDown,
}: ApiStatusCardProps) {
  const { t } = useTranslation("settings");
  const health = isDown ? "down" : status ? "live" : "checking";
  return (
    <Panel
      as="section"
      aria-label={t("apiStatus.label")}
      data-cy="api-status-card"
      px="4"
      py="3"
      gap="2"
    >
      <Flex
        align="center"
        gap="2.5"
        fontSize="xs"
        color="text.muted"
        wrap="wrap"
      >
        <StatusBadge
          role="status"
          data-health={health}
          status={isDown ? "error" : status ? "success" : "neutral"}
          isLive={health === "live"}
          label={t(`apiStatus.${health}`)}
        />
        {status && !isDown ? (
          <>
            <Text
              as="span"
              fontVariantNumeric="tabular-nums"
              title={t("apiStatus.latencyHint")}
            >
              {t("apiStatus.latency", { ms: status.latencyMs })}
            </Text>
            <Text as="span" aria-hidden>
              ·
            </Text>
          </>
        ) : null}
        <Text as="span">
          {t(section === "mcp" ? "apiStatus.transport" : "connect.rest")}
        </Text>
      </Flex>

      <Flex align="center" gap="2.5" minW={0}>
        <Text
          textStyle="mono"
          fontSize="sm"
          letterSpacing="-0.03em"
          truncate
          data-cy={`api-status-${section}-url`}
        >
          {url}
        </Text>
        <CopyButton
          value={url}
          ariaLabel={t(
            section === "mcp" ? "apiStatus.copyMcp" : "apiStatus.copyApi",
          )}
          color="text.muted"
          flexShrink={0}
        />
      </Flex>
    </Panel>
  );
});
