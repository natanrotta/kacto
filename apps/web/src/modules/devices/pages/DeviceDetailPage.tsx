import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Suspense } from "react";
import { Box, Button, HStack, Skeleton } from "@chakra-ui/react";

import { Link as RouterLink } from "react-router-dom";
import { ErrorCodes } from "@kacto/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { AppError } from "@/core/errors/AppError";
import { DetailPageGuard } from "@/design-system/feedback/DetailPageGuard";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { PageTabs } from "@/design-system/navigation/PageTabs";
import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";
import { DeviceOverview } from "@/modules/devices/components/DeviceOverview";
import { ReconnectButton } from "@/modules/devices/components/ReconnectButton";
import { DeviceStatusLabel } from "@/modules/devices/components/DeviceStatusBadge";
import { DeviceWebhooksTab } from "@/modules/devices/components/DeviceWebhooksTab";

import type { Device } from "@/modules/devices/domain/entities/Device";
import { useDeviceDetailPageController } from "@/modules/devices/hooks/useDeviceDetailPageController";
import type { DeviceDetailPageProps } from "@/modules/devices/hooks/useDeviceDetailPageController";
import { useDeviceDetailController } from "@/modules/devices/hooks/useDeviceDetailController";

/** One device: a header with the way back, and its tabs. The tab is in the
 *  URL (`?tab=`), so a link can open the device on one of them. */
export function DeviceDetailPage(props: DeviceDetailPageProps) {
  const { renderSandbox, t, device, isLoading, error, inboxPath } =
    useDeviceDetailPageController(props);

  return (
    <>
      <PageHeader
        parent={{ label: t("list.title"), to: ROUTE_PATHS.devices }}
        leading={device && <DeviceTypeIcon type={device.type} boxSize={5} />}
        title={device?.name ?? t("list.columns.device")}
        titleAfter={device && <DeviceStatusLabel status={device.status} />}
        actions={
          device && (
            <HStack gap="2">
              {device.type !== "WHATSAPP" ? (
                <ReconnectButton
                  device={device}
                  variant="outline"
                  data-cy="header-reconnect"
                />
              ) : null}
              <Button asChild size="sm">
                <RouterLink to={inboxPath}>{t("detail.viewChats")}</RouterLink>
              </Button>
            </HStack>
          )
        }
      />
      <DetailPageGuard
        isLoading={isLoading}
        // A device that does not exist (or left) is not a failure to load.
        error={isMissing(error) ? undefined : error}
        entity={device}
        skeletonVariant="two-column"
        notFoundMessage={t("detail.notFound")}
      >
        {device && (
          <DeviceDetail device={device} renderSandbox={renderSandbox} />
        )}
      </DetailPageGuard>
    </>
  );
}

const isMissing = (error: unknown) =>
  error instanceof AppError &&
  (error.code === ErrorCodes.DEVICE_NOT_FOUND || error.statusCode === 404);

function DeviceDetail(props: { device: Device } & DeviceDetailPageProps) {
  const { device, renderSandbox, t, tab, items, handleTab } =
    useDeviceDetailController(props);

  return (
    <Box mx={PAGE_GUTTER_X_BLEED} mt={PAGE_GUTTER_TOP_BLEED} pb="10">
      <PageTabs
        items={items}
        value={tab}
        onChange={handleTab}
        ariaLabel={t("detail.tabs.label")}
        px={PAGE_GUTTER_X}
      >
        {tab === "sandbox" ? (
          // The sandbox runs edge to edge: the form and the phone side by
          // side, with no card around them.
          <Box mb="-10">
            <Suspense
              fallback={
                <DelayedSkeleton>
                  <Skeleton h="560px" />
                </DelayedSkeleton>
              }
            >
              {renderSandbox?.(device)}
            </Suspense>
          </Box>
        ) : (
          <Box px={PAGE_GUTTER_X} pt={PAGE_GUTTER_TOP}>
            {tab === "overview" ? (
              <DeviceOverview device={device} />
            ) : (
              <DeviceWebhooksTab device={device} />
            )}
          </Box>
        )}
      </PageTabs>
    </Box>
  );
}
