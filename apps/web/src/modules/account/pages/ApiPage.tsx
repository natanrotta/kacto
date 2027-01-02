import { SettingsHeader } from "@/design-system/layout/SettingsHeader";

import { Button, chakra, Flex, Icon } from "@chakra-ui/react";

import { Link as RouterLink } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { FiBookOpen, FiPlus } from "@/design-system/foundations/icons";

import { ApiStatusCard } from "@/modules/account/components/ApiStatusCard";
import { ApiTokensPanel } from "@/modules/account/components/ApiTokensPanel";
import { OAuthGrantsPanel } from "@/modules/account/components/OAuthGrantsPanel";
import { ConnectPanel } from "@/modules/account/components/ConnectPanel";
import { CreateApiTokenModal } from "@/modules/account/components/CreateApiTokenModal";

import { useApiPageController } from "@/modules/account/hooks/useApiPageController";

/** Both integrations use the same account tokens. Each has its own setup. */
export function ApiPage({ section = "api" }: { section?: "api" | "mcp" }) {
  const mcp = section === "mcp";
  const {
    t,
    endpoints,
    statusQuery,
    agents,
    createModal,
    created,
    setCreated,
    handleRevoked,
    handleDownloadCollection,
  } = useApiPageController();

  return (
    <>
      <SettingsHeader section={section}>
        <Button size="sm" variant="outline" asChild>
          <RouterLink
            to={
              mcp
                ? ROUTE_PATHS.apiReference + "?surface=mcp"
                : ROUTE_PATHS.apiReference
            }
            data-cy="api-reference-link"
            aria-label={t("apiPage.reference")}
            title={t("apiPage.reference")}
          >
            <Icon boxSize={3.5}>
              <FiBookOpen />
            </Icon>
            <chakra.span hideBelow="sm">{t("apiPage.reference")}</chakra.span>
          </RouterLink>
        </Button>
        <Button size="sm" onClick={createModal.onOpen}>
          <Icon boxSize={3.5}>
            <FiPlus />
          </Icon>
          {t("apiPage.newToken")}
        </Button>
      </SettingsHeader>
      <Flex
        direction={{ base: "column", "2xl": "row" }}
        align={{ base: "stretch", "2xl": "flex-start" }}
        gap="4"
      >
        <Flex direction="column" gap="4" flex="1" minW={0}>
          <ApiStatusCard
            url={mcp ? endpoints.mcp : endpoints.rest}
            section={section}
            status={statusQuery.data}
            isDown={statusQuery.isError}
          />
          <ApiTokensPanel
            section={section}
            agents={agents}
            onRevoked={handleRevoked}
          />
          {mcp && <OAuthGrantsPanel />}
        </Flex>
        <ConnectPanel
          tab={mcp ? "mcp" : "rest"}
          restUrl={endpoints.rest}
          mcpUrl={endpoints.mcp}
          agents={agents}
          token={created?.token ?? null}
          onDownloadCollection={handleDownloadCollection}
        />
      </Flex>
      <CreateApiTokenModal
        isOpen={createModal.open}
        onClose={createModal.onClose}
        agents={agents}
        onCreated={setCreated}
      />
    </>
  );
}
