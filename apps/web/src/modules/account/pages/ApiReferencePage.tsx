import { useFeature } from "@/core/access/FeatureContext";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { Box, Flex, Heading, Skeleton, Stack, Text } from "@chakra-ui/react";

import {
  WEBHOOK_EVENT_TYPES,
  SAMPLE_BATCH_COMPLETED,
  sampleAccountEvent,
} from "@kacto/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiBookOpen,
  FiBot,
  FiCode,
  FiSearch,
  FiWebhook,
} from "@/design-system/foundations/icons";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { Notice } from "@/design-system/feedback/Notice";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import {
  EventItem,
  McpPromptItem,
  McpToolItem,
  RestEndpointItem,
} from "@/modules/account/components/ReferenceItems";

import { REST_ENDPOINTS } from "@/modules/account/utils/publicApiReference";
import { useApiReferencePageController } from "@/modules/account/hooks/useApiReferencePageController";
import type { Surface } from "@/modules/account/hooks/useApiReferencePageController";

/** Every event, and the mass operation that tells many at once. */
const EVENT_COUNT = WEBHOOK_EVENT_TYPES.length + 1;

/** The send examples share one route: count each method and path once. */
const REST_ROUTE_COUNT = new Set(
  REST_ENDPOINTS.map(({ method, path }) => `${method} ${path}`),
).size;

/** A titled group of the reference. */
function Group({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <Box as="section" aria-labelledby={id}>
      <Flex align="baseline" gap="2" mb="2.5">
        <Heading id={id} as="h2" fontSize="sm" fontWeight="semibold">
          {title}
        </Heading>
        <Text fontSize="xs" color="text.muted">
          {count}
        </Text>
      </Flex>
      <Stack gap="2">{children}</Stack>
    </Box>
  );
}

/**
 * The reference of the public surface, like a Swagger: every REST route of
 * `/api/v1`, every tool and prompt of the MCP server and every event of the
 * account's webhooks, each opening to show how it works. The MCP list comes
 * from the server itself.
 */
export function ApiReferencePage() {
  const {
    t,
    tw,
    surface,
    search,
    setSearch,
    baseUrl,
    mcpQuery,
    setSurface,
    restGroups,
    mcpGroups,
    prompts,
    eventGroups,
    showsBatch,
    mcpCount,
    isEmpty,
  } = useApiReferencePageController();
  const phase = useLoadingPhase(
    surface === "mcp" && mcpQuery.isPending,
    "primary",
  );

  const hasMcp = useFeature("MCP");
  const loadingMcp = surface === "mcp" && phase !== "ready";
  return (
    <>
      <PageHeader
        icon={FiBookOpen}
        parent={
          surface === "mcp" && hasMcp
            ? { label: t("page.nav.mcp.label"), to: ROUTE_PATHS.mcp }
            : { label: t("page.nav.api.label"), to: ROUTE_PATHS.api }
        }
        title={t("apiReference.title")}
        description={t("apiReference.description")}
        actions={
          <>
            <Box w={{ base: "full", md: "280px" }} role="search">
              <FilterBar
                size="sm"
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder={t("apiReference.search")}
              />
            </Box>
            <SegmentedControl<Surface>
              ariaLabel={t("apiReference.surface")}
              value={surface}
              onChange={setSurface}
              options={[
                {
                  value: "rest",
                  icon: <FiCode />,
                  label: t("apiReference.rest", { count: REST_ROUTE_COUNT }),
                },
                {
                  value: "mcp",
                  icon: <FiBot />,
                  label:
                    loadingMcp || mcpCount === undefined
                      ? t("apiReference.mcpLoading")
                      : t("apiReference.mcp", { count: mcpCount }),
                },
                {
                  value: "events",
                  icon: <FiWebhook />,
                  label: t("apiReference.events", { count: EVENT_COUNT }),
                },
              ]}
            />
          </>
        }
      />
      <Stack gap="5" data-cy="api-reference">
        {surface === "rest" ? (
          <Text fontSize="sm" color="text.secondary">
            {t("apiReference.restIntro")}{" "}
            <Text as="span" textStyle="mono" fontSize="xs">
              {baseUrl}
            </Text>
          </Text>
        ) : (
          <Text fontSize="sm" color="text.secondary">
            {t(
              surface === "mcp"
                ? "apiReference.mcpIntro"
                : "apiReference.eventsIntro",
            )}
          </Text>
        )}

        {surface === "mcp" && phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack gap="2" data-cy="api-reference-loading">
              {[0, 1, 2, 3, 4].map((index) => (
                <Skeleton key={index} h="12" borderRadius="xl" />
              ))}
            </Stack>
          </DelayedSkeleton>
        ) : null}

        {surface === "mcp" && !loadingMcp && mcpQuery.isError ? (
          <Notice tone="error">{t("apiReference.mcpError")}</Notice>
        ) : null}

        {!loadingMcp && isEmpty ? (
          <EmptyState
            icon={FiSearch}
            title={t("apiReference.empty")}
            description={t("apiReference.emptyDescription")}
            actionLabel={t("apiReference.clearSearch")}
            onAction={() => setSearch("")}
            size="sm"
          />
        ) : null}

        {surface === "rest"
          ? restGroups.map(({ group, endpoints }) => (
              <Group
                key={group}
                id={`rest-group-${group}`}
                title={t(`apiReference.restGroups.${group}`)}
                count={endpoints.length}
              >
                {endpoints.map((endpoint) => (
                  <RestEndpointItem
                    key={endpoint.id}
                    endpoint={endpoint}
                    baseUrl={baseUrl}
                  />
                ))}
              </Group>
            ))
          : null}

        {surface === "events" ? (
          <>
            {eventGroups.map(({ kind, events }) => (
              <Group
                key={kind}
                id={`event-group-${kind}`}
                title={tw(`kinds.${kind}`)}
                count={events.length}
              >
                {events.map((type) => (
                  <EventItem
                    key={type}
                    sample={sampleAccountEvent(type)}
                    label={tw(`events.${type}`)}
                  />
                ))}
              </Group>
            ))}
            {showsBatch ? (
              <Group
                id="event-group-batch"
                title={t("apiReference.mass")}
                count={1}
              >
                <EventItem
                  sample={SAMPLE_BATCH_COMPLETED}
                  label={tw("events.batch.completed")}
                  hint={t("apiReference.batchHint")}
                />
              </Group>
            ) : null}
          </>
        ) : null}

        {surface === "mcp" && !loadingMcp ? (
          <>
            {mcpGroups.map(({ group, tools }) => (
              <Group
                key={group}
                id={`mcp-group-${group}`}
                title={t(`apiReference.mcpGroups.${group}`)}
                count={tools.length}
              >
                {tools.map((tool) => (
                  <McpToolItem key={tool.name} tool={tool} />
                ))}
              </Group>
            ))}
            {prompts.length > 0 ? (
              <Group
                id="mcp-group-prompts"
                title={t("apiReference.prompts")}
                count={prompts.length}
              >
                {prompts.map((prompt) => (
                  <McpPromptItem key={prompt.name} prompt={prompt} />
                ))}
              </Group>
            ) : null}
          </>
        ) : null}
      </Stack>
    </>
  );
}
