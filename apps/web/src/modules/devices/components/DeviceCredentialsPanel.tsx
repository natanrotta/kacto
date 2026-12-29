import { FieldError } from "@/design-system/forms/FieldError";
import { Button, Flex } from "@chakra-ui/react";

import { FiKey } from "@/design-system/foundations/icons";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { formatDateTime } from "@/shared/utils/date/date";
import { ToneTile } from "@/design-system/layout/ToneTile";

import { useDeviceCredentialsPanelController } from "@/modules/devices/hooks/useDeviceCredentialsPanelController";
import type { DeviceCredentialsPanelProps } from "@/modules/devices/hooks/useDeviceCredentialsPanelController";

/**
 * Credenciais of a device of Meta's APIs: whether its token still works (and
 * for how long), how to ask Meta now ("Verificar agora": nothing checks it by
 * the clock), and the one way to renew it: reconnecting, a new login with
 * Facebook (`useMetaReconnect`).
 */
export function DeviceCredentialsPanel(props: DeviceCredentialsPanelProps) {
  const { device, t, check, reconnect, health, handleCheck } =
    useDeviceCredentialsPanelController(props);

  return (
    <Panel
      data-cy="device-credentials"
      icon={<ToneTile icon={FiKey} tone="info" />}
      title={
        <Flex as="span" align="center" gap="2" wrap="wrap">
          {t("credentials.title")}
          <StatusBadge
            status={health.tone}
            label={t(`credentials.health.${health.key}`, {
              date: device.tokenExpiresAt
                ? formatDateTime(device.tokenExpiresAt)
                : "",
            })}
          />
        </Flex>
      }
      description={t(`credentials.scope.${device.type}`)}
      actions={
        <Flex gap="2" wrap="wrap" justify="flex-end">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCheck}
            loading={check.isPending}
            data-cy="credentials-check"
          >
            {t("credentials.check")}
          </Button>
          <Button
            size="sm"
            onClick={() => void reconnect.reconnect()}
            disabled={!reconnect.isReady}
            loading={reconnect.isBusy}
            data-cy="credentials-relogin"
          >
            {t("credentials.relogin")}
          </Button>
        </Flex>
      }
    >
      {reconnect.problem ? (
        <FieldError px="4" py="3" fontSize="sm">
          {reconnect.problem}
        </FieldError>
      ) : null}
    </Panel>
  );
}
