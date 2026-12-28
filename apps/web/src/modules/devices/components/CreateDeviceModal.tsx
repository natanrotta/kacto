import { Button, Flex, Skeleton, Stack } from "@chakra-ui/react";

import { HISTORY_SYNC_DAYS } from "@pingo/shared-types";
import { AppModal } from "@/design-system/overlays/AppModal";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { Notice } from "@/design-system/feedback/Notice";
import { CheckboxField } from "@/design-system/forms/CheckboxField";
import { FormField } from "@/design-system/forms/FormField";

import { DeviceTypeOptions } from "@/modules/devices/components/DeviceTypeOptions";
import { MetaNextSteps } from "@/modules/devices/components/MetaSignupGuide";
import { MetaSignupSection } from "@/modules/devices/components/MetaSignupSection";
import { QrPairingStep } from "@/modules/devices/components/QrPairingStep";
import { WebhookSecretReveal } from "@/modules/devices/components/WebhookSecretReveal";

import { useCreateDeviceModalController } from "@/modules/devices/hooks/useCreateDeviceModalController";
import type { CreateDeviceModalProps } from "@/modules/devices/hooks/useCreateDeviceModalController";

interface ChannelSetup {
  enabled: boolean;
  login: unknown;
}

/** Whether this server can connect it: the channel is on and it has a login
 *  of Meta. If the check fails, the next step says so and offers a retry. */
const isEnabled = ({
  data,
  isError,
}: {
  data?: ChannelSetup;
  isError: boolean;
}): boolean | undefined =>
  data ? data.enabled && Boolean(data.login) : isError || undefined;

/**
 * Novo dispositivo, in steps: (1) the channel → (2) a QR number's name, or the
 * login of Meta's channels, itself in steps that show one at a time (what it
 * asks for and Meta's button, the wait, the numbers or accounts to pick from,
 * what went wrong: `useMetaSignup`) → (3) for a QR number, the code to read,
 * which turns into "connected" by itself (polled every 3 s, `useQrPairing`);
 * for Meta's channels, what is left to do. The one-time webhook secret shows
 * in that last step: the modal never fetches it again.
 */
export function CreateDeviceModal(props: CreateDeviceModalProps) {
  const {
    isOpen,
    t,
    tc,
    setupQuery,
    instagramSetupQuery,
    flow,
    type,
    created,
    nameForm,
    metaSetup,
    signup,
    resetSignup,
    pairing,
    handleClose,
    handleBack,
    handleGoToDevice,
  } = useCreateDeviceModalController(props);

  if (created && type === "WHATSAPP") {
    const isConnected = pairing.state === "connected";
    return (
      <AppModal
        isOpen={isOpen}
        onClose={handleClose}
        title={t(isConnected ? "qr.pair.connectedTitle" : "qr.pair.title")}
        titleIcon={<DeviceTypeIcon type="WHATSAPP" />}
        // The secret shows only here: a stray click must not lose it.
        isDismissible={false}
        primaryActionLabel={t(
          isConnected ? "secret.goToDevice" : "qr.pair.scanned",
        )}
        onPrimaryAction={isConnected ? handleGoToDevice : pairing.checkNow}
        isPrimaryDisabled={!isConnected && pairing.state !== "waiting"}
        onCancelAction={handleClose}
        cancelActionLabel={
          isConnected ? tc("actions.close") : t("qr.pair.later")
        }
        scrollBehavior="inside"
      >
        <QrPairingStep
          state={pairing.state}
          qrDataUrl={pairing.qrDataUrl}
          secret={created.webhookSecret}
          onRetry={pairing.retry}
        />
      </AppModal>
    );
  }

  if (created) {
    return (
      <AppModal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("secret.title")}
        titleIcon={type ? <DeviceTypeIcon type={type} /> : undefined}
        isDismissible={false}
        cancelActionLabel={tc("actions.close")}
        primaryActionLabel={t("secret.goToDevice")}
        onPrimaryAction={handleGoToDevice}
        scrollBehavior="inside"
      >
        <Stack gap={6}>
          <WebhookSecretReveal secret={created.webhookSecret} />
          {type && type !== "WHATSAPP" && <MetaNextSteps kind={type} />}
        </Stack>
      </AppModal>
    );
  }

  if (!type) {
    return (
      <AppModal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("create.title")}
        hideFooter
        scrollBehavior="inside"
      >
        <DeviceTypeOptions
          enabled={{
            WHATSAPP_OFFICIAL: isEnabled(setupQuery),
            INSTAGRAM: isEnabled(instagramSetupQuery),
          }}
          onSelect={flow.chooseType}
        />
      </AppModal>
    );
  }

  if (type !== "WHATSAPP") {
    const setup = metaSetup;
    const { step } = signup.state;
    return (
      <AppModal
        isOpen={isOpen}
        onClose={handleClose}
        title={t(`create.stepTitle.${type}`)}
        titleIcon={<DeviceTypeIcon type={type} />}
        // From the button, back to the channels; from any later step, back
        // to the button, with nothing of the login kept.
        onCancelAction={step === "intro" ? handleBack : resetSignup}
        cancelActionLabel={tc("actions.back")}
        isLocked={signup.isLocked}
        scrollBehavior="inside"
      >
        <Stack gap={4}>
          {flow.mayExist && (step === "intro" || step === "problem") && (
            <Notice title={t("create.mayExist.title")}>
              {t("create.mayExist.description")}
            </Notice>
          )}
          {setup.data?.login ? (
            <MetaSignupSection
              kind={type}
              state={signup.state}
              isReady={signup.isReady}
              onStart={() => void signup.start()}
              onChoose={signup.choose}
              onRetry={signup.retry}
            />
          ) : setup.isError ? (
            <Notice tone="error">
              <Flex align="center" justify="space-between" gap={3} wrap="wrap">
                {t("create.signup.problem.setupFailed")}
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void setup.refetch()}
                >
                  {tc("actions.retry")}
                </Button>
              </Flex>
            </Notice>
          ) : setup.data ? (
            <Notice tone="warning">
              {t(
                type === "INSTAGRAM"
                  ? "create.instagramDisabled"
                  : "create.officialDisabled",
              )}
            </Notice>
          ) : (
            <Skeleton h={12} borderRadius="lg" />
          )}
        </Stack>
      </AppModal>
    );
  }

  return (
    <AppModal
      isOpen={isOpen}
      onClose={handleClose}
      title={t(`create.stepTitle.${type}`)}
      titleIcon={<DeviceTypeIcon type={type} />}
      primaryActionLabel={t("create.generateQr")}
      submitOnEnter
      onPrimaryAction={() => void flow.submit()}
      isPrimaryLoading={flow.isSubmitting}
      // The answer has the secret, which nothing can show or create again.
      isLocked={flow.isSubmitting}
      onCancelAction={handleBack}
      cancelActionLabel={tc("actions.back")}
      scrollBehavior="inside"
    >
      <Stack gap={4}>
        <FormField
          label={t("create.nameLabel")}
          placeholder={t("create.namePlaceholder")}
          helperText={t("create.nameHelper")}
          value={nameForm.formData.name}
          onChange={(value) => nameForm.setField("name", value)}
          error={nameForm.errors.name ? t("create.errors.required") : undefined}
          autoFocus
        />
        <CheckboxField
          label={t("create.syncHistory.label", { days: HISTORY_SYNC_DAYS })}
          description={t("create.syncHistory.description", {
            days: HISTORY_SYNC_DAYS,
          })}
          checked={flow.syncHistory}
          onChange={flow.setSyncHistory}
        />
      </Stack>
    </AppModal>
  );
}
