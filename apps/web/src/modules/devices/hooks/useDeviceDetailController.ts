import { useCallback, useMemo } from "react";

import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { type PageTabItem } from "@/design-system/navigation/PageTabs";

import { useWebhookDeliveriesQuery } from "@/modules/devices/application/queries/useDevices";
import type { Device } from "@/modules/devices/domain/entities/Device";

import type { DeviceDetailPageProps } from "@/modules/devices/hooks/useDeviceDetailPageController";

const TABS = ["overview", "webhooks", "sandbox"] as const;

type DeviceTab = (typeof TABS)[number];

const isTab = (value: string | null): value is DeviceTab =>
  TABS.includes(value as DeviceTab);
export function useDeviceDetailController({
  device,
  renderSandbox,
}: { device: Device } & DeviceDetailPageProps) {
  const { t } = useTranslation("devices");
  const [params, setParams] = useSearchParams();
  // Every channel sends something (`CHANNEL_CAPABILITIES`).
  const hasSandbox = renderSandbox !== undefined;
  // A webhook nobody received puts a dot on its tab, wherever the user is.
  const { data: failed = [] } = useWebhookDeliveriesQuery(device.id);
  const hasFailures = failed.length > 0;
  const requested = params.get("tab");
  const tab: DeviceTab =
    isTab(requested) && (requested !== "sandbox" || hasSandbox)
      ? requested
      : "overview";

  const items = useMemo<PageTabItem[]>(
    () => [
      {
        value: "overview",
        label: t("detail.tabs.overview"),
      },
      {
        value: "webhooks",
        label: t("detail.tabs.webhooks"),
        hasAlert: hasFailures,
        alertLabel: t("detail.tabs.webhooksAlert"),
      },
      ...(hasSandbox
        ? [
            {
              value: "sandbox",
              label: t("detail.tabs.sandbox"),
            },
          ]
        : []),
    ],
    [hasFailures, hasSandbox, t],
  );

  const handleTab = useCallback(
    (value: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value === "overview") next.delete("tab");
          else next.set("tab", value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const inboxPath = `${ROUTE_PATHS.inbox}?${new URLSearchParams({ device: device.id })}`;
  return { device, renderSandbox, t, tab, items, handleTab, inboxPath };
}
