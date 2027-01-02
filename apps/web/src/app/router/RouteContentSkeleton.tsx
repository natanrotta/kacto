import { Box, Flex, SimpleGrid, Skeleton, Stack } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { matchPath, useLocation, useSearchParams } from "react-router-dom";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { DetailPageSkeleton } from "@/design-system/feedback/DetailPageSkeleton";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { Panel } from "@/design-system/layout/Panel";
import { useFallbackPhase } from "@/design-system/motion";
import { navigationItems } from "@/app/layout/navigation";
import { ChatListSkeleton } from "@/modules/conversations";
import { HomeSkeleton } from "@/modules/home/routes";
import { CatalogSkeleton } from "@/modules/marketplace/routes";
import { PipelineBoardSkeleton } from "@/modules/pipeline/routes";
import { FilterBarSkeleton } from "./FilterBarSkeleton";
import { ROUTE_PATHS } from "./RoutePaths";

const headings: Record<string, [string, string?]> = {
  [ROUTE_PATHS.home]: ["home:title"],
  [ROUTE_PATHS.contacts]: ["contacts:title", "contacts:description"],
  [ROUTE_PATHS.calendar]: ["calendar:title"],
  [ROUTE_PATHS.pipelineBoard]: ["pipeline:title"],
  [ROUTE_PATHS.inbox]: ["conversations:title"],
  [ROUTE_PATHS.emailMarketing]: [
    "emailMarketing:page.title",
    "emailMarketing:page.description",
  ],
  [ROUTE_PATHS.aiActions]: [
    "aiActions:page.title",
    "aiActions:page.description",
  ],
  [ROUTE_PATHS.settings]: ["settings:page.title"],
  [ROUTE_PATHS.marketplace]: ["marketplace:page.title"],
  [ROUTE_PATHS.apiReference]: [
    "settings:apiReference.title",
    "settings:apiReference.description",
  ],
};

/** The auth check has no authorized destination yet. Once inside the shell
 * the real heading is available even while the route bundle is in flight. */
export function RouteContentSkeleton({ page }: { page?: string }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const detail = page && matchPath(ROUTE_PATHS.deviceDetail, page);
  const { pathname } = useLocation();
  const section =
    pathname === ROUTE_PATHS.devices
      ? "devices"
      : pathname === ROUTE_PATHS.templates
        ? "templates"
        : matchPath(ROUTE_PATHS.customFieldTemplate, pathname)
          ? "custom-fields"
          : (params.get("tab") ?? "profile");
  const pending = useFallbackPhase(
    page === ROUTE_PATHS.settings ? section : detail ? "detail" : "primary",
  );
  if (detail) {
    return (
      <>
        <PageHeader
          parent={{ label: t("devices:list.title"), to: ROUTE_PATHS.devices }}
          title={t("devices:list.columns.device")}
        />
        <DelayedSkeleton phase={pending}>
          <DetailPageSkeleton variant="two-column" />
        </DelayedSkeleton>
      </>
    );
  }
  const heading = page && headings[page];
  if (!heading) {
    return (
      <DelayedSkeleton phase={pending}>
        <Box mb={6}>
          <FilterBarSkeleton header />
        </Box>
        <DetailPageSkeleton variant="single" />
      </DelayedSkeleton>
    );
  }

  const header = (
    <PageHeader
      title={t(heading[0])}
      description={heading[1] ? t(heading[1]) : undefined}
      icon={navigationItems.find((item) => item.to === page)?.icon}
    />
  );
  const body = () => {
    switch (page) {
      case ROUTE_PATHS.calendar:
        return (
          <Panel>
            <DelayedSkeleton phase={pending}>
              <Flex p="3" justify="space-between">
                <Skeleton h="8" w="32" />
                <Skeleton h="8" w="40" />
              </Flex>
              <SimpleGrid columns={7} gap="1px" bg="border.subtle">
                {Array.from({ length: 35 }, (_, i) => (
                  <Box key={i} bg="bg.surface" minH="24" p="2">
                    <Skeleton boxSize="5" borderRadius="full" />
                  </Box>
                ))}
              </SimpleGrid>
            </DelayedSkeleton>
          </Panel>
        );
      case ROUTE_PATHS.home:
        return <HomeSkeleton phase={pending} />;
      case ROUTE_PATHS.pipelineBoard:
        return <PipelineBoardSkeleton phase={pending} />;
      case ROUTE_PATHS.marketplace:
        return (
          <CatalogSkeleton
            phase={pending}
            showBanner={params.get("view") !== "installed"}
          />
        );
      case ROUTE_PATHS.inbox:
        return (
          <DelayedSkeleton phase={pending}>
            <FilterBarSkeleton />
            <ChatListSkeleton rows={5} />
          </DelayedSkeleton>
        );
      case ROUTE_PATHS.settings:
        return (
          <Flex gap="5">
            <Stack
              opacity={pending === "pending" ? 0 : 1}
              hideBelow="lg"
              w="52"
              gap="4"
              aria-hidden
            >
              {[0, 1, 2, 3, 4].map((item) => (
                <Skeleton key={item} h="8" />
              ))}
            </Stack>
            <Box flex="1" minW="0">
              <DelayedSkeleton phase={pending}>
                <DetailPageSkeleton variant="single" />
              </DelayedSkeleton>
            </Box>
          </Flex>
        );
      case ROUTE_PATHS.apiReference:
        return (
          <DelayedSkeleton phase={pending}>
            <DetailPageSkeleton variant="single" />
          </DelayedSkeleton>
        );
      default:
        return (
          <Panel>
            <Box p="3" opacity={pending === "pending" ? 0 : 1}>
              <FilterBarSkeleton />
            </Box>
            <TableSkeleton
              phase={pending}
              columns={page === ROUTE_PATHS.contacts ? 6 : 4}
            />
          </Panel>
        );
    }
  };
  return (
    <Box
      aria-busy="true"
      data-cy="route-skeleton"
      maxW={page === ROUTE_PATHS.inbox ? "340px" : undefined}
    >
      {header}
      {body()}
    </Box>
  );
}
