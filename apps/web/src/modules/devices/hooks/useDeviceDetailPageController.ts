import { type ReactNode } from "react";

import { useTranslation } from "react-i18next";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useParams } from "react-router-dom";

import { useDeviceDetailQuery } from "@/modules/devices/application/queries/useDevices";
import type { Device } from "@/modules/devices/domain/entities/Device";

export interface DeviceDetailPageProps {
  /** The Sandbox tab, which belongs to the messaging module: the router
   *  composes it in. Without it, the device has no such tab. */
  renderSandbox?: (device: Device) => ReactNode;
}
export function useDeviceDetailPageController({
  renderSandbox,
}: DeviceDetailPageProps) {
  const { t } = useTranslation("devices");
  const { id = "" } = useParams();
  const { data: device, isLoading, error } = useDeviceDetailQuery(id);
  const inboxPath = `${ROUTE_PATHS.inbox}?${new URLSearchParams({ device: id })}`;
  return { renderSandbox, t, device, isLoading, error, inboxPath };
}
