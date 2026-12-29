import { SettingsHeader } from "@/design-system/layout/SettingsHeader";

import { Button, chakra, Flex, Icon } from "@chakra-ui/react";

import { Link as RouterLink } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiBookOpen,
  FiDownload,
  FiPlus,
} from "@/design-system/foundations/icons";

import { ApiStatusCard } from "@/modules/account/components/ApiStatusCard";
import { ApiTokensPanel } from "@/modules/account/components/ApiTokensPanel";
import { OAuthGrantsPanel } from "@/modules/account/components/OAuthGrantsPanel";
import { ConnectPanel } from "@/modules/account/components/ConnectPanel";
import { CreateApiTokenModal } from "@/modules/account/components/CreateApiTokenModal";

import { useApiPageController } from "@/modules/account/hooks/useApiPageController";

/**
 * API e MCP: whether the API answers, the account's tokens, the applications
 * connected by OAuth, and how a system connects: by MCP at the URL of an
 * agent, or by REST.
 */
export function ApiPage() {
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
      <SettingsHeader section="api">
        <Button size="sm" variant="outline" asChild>
          <RouterLink
            to={ROUTE_PATHS.apiReference}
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
        <Button
          size="sm"
          variant="outline"
          onClick={handleDownloadCollection}
          aria-label={t("apiPage.collection.button")}
          title={t("apiPage.collection.button")}
        >
          <Icon boxSize={3.5}>
            <FiDownload />
          </Icon>
          <chakra.span hideBelow="sm">
            {t("apiPage.collection.button")}
          </chakra.span>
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
            mcpUrl={endpoints.mcp}
            status={statusQuery.data}
            isDown={statusQuery.isError}
          />
          <ApiTokensPanel agents={agents} onRevoked={handleRevoked} />
          <OAuthGrantsPanel />
        </Flex>
        <ConnectPanel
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
