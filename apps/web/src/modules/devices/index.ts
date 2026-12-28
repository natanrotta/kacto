export type {
  Device,
  DeviceQr,
  DeviceStatus,
  DeviceWebhooks,
  DeviceType,
  InstagramDevice,
  MetaDevice,
  OfficialDevice,
  WhatsAppDevice,
} from "@/modules/devices/domain/entities/Device";
export {
  useDevicesListQuery,
  useDeviceGroupsQuery,
} from "@/modules/devices/application/queries/useDevices";
export {
  canSendNow,
  DEVICE_CAPABILITIES,
} from "@/modules/devices/utils/deviceCapabilities";
export {
  useQrPairingSession,
  type QrPairingSource,
  type QrPairingState,
} from "@/modules/devices/application/cache/useQrPairing";
export { QrPairingStep } from "@/modules/devices/components/QrPairingStep";
export { HistorySyncWidget } from "@/modules/devices/components/HistorySyncWidget";
export { DevicesListPage } from "@/modules/devices/pages/DevicesListPage";
export { DeviceDetailPage } from "@/modules/devices/pages/DeviceDetailPage";
