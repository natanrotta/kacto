import { SaveButton } from "@/design-system/actions/SaveButton";

import { Box, Button, chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiImage } from "@/design-system/foundations/icons";
import { FormField } from "@/design-system/forms/FormField";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { Panel } from "@/design-system/layout/Panel";

import { DeviceAvatar } from "@/modules/devices/components/DeviceAvatar";
import { DeviceDetailRows } from "@/modules/devices/components/DeviceDetailRows";

import { deviceInfo } from "@/modules/devices/utils/deviceInfo";

import { useDeviceImageRowController } from "@/modules/devices/hooks/useDeviceImageRowController";
import { AVATAR_TYPES } from "@/modules/devices/hooks/useDeviceImageRowController";
import type { DeviceInfoPanelProps } from "@/modules/devices/hooks/useDeviceImageRowController";
import { useDeviceNameFormController } from "@/modules/devices/hooks/useDeviceNameFormController";

/**
 * Identificação: the device's photo (with "Enviar imagem"), its name, saved by
 * the button beside the field (only while it differs from the saved one, is
 * not empty and fits), and who it is on the channel (the number, the user).
 */
export function DeviceInfoPanel({ device }: DeviceInfoPanelProps) {
  const { t } = useTranslation("devices");
  const rows = deviceInfo(device, t).filter(
    (item) => item.group === "identity",
  );

  return (
    <Panel
      icon={<DeviceTypeIcon type={device.type} boxSize={8} />}
      title={t("detail.identity")}
      description={t(`list.group.${device.type}`)}
      data-cy="device-identity"
    >
      <DeviceImageRow device={device} />
      <DeviceNameForm device={device} />
      {rows.length > 0 ? (
        <Box borderTopWidth="1px" borderColor="border.subtle">
          <DeviceDetailRows rows={rows} />
        </Box>
      ) : null}
    </Panel>
  );
}

function DeviceImageRow(props: DeviceInfoPanelProps) {
  const { device, t, upload, input, handleFile } =
    useDeviceImageRowController(props);

  return (
    <Flex
      align="center"
      gap="4"
      px="4"
      py="4"
      wrap={{ base: "wrap", sm: "nowrap" }}
      borderBottomWidth="1px"
      borderColor="border.subtle"
    >
      <DeviceAvatar
        device={device}
        size="xl"
        badge={
          <Flex
            align="center"
            justify="center"
            boxSize="6"
            borderRadius="full"
            bg="bg.ink"
            color="text.onInk"
            boxShadow="0 0 0 2px {colors.bg.surface}"
          >
            <Icon boxSize="3">
              <FiImage />
            </Icon>
          </Flex>
        }
      />
      <Box flex="1" minW="180px" lineHeight="1.4">
        <Text fontSize="sm" fontWeight="600" color="text.primary">
          {t("detail.image.title")}
        </Text>
        <Text fontSize="xs" color="text.muted">
          {t("detail.image.hint")}
        </Text>
      </Box>
      <chakra.input
        ref={input}
        type="file"
        accept={AVATAR_TYPES.join(",")}
        display="none"
        onChange={handleFile}
        data-cy="device-image-input"
      />
      <Button
        variant="outline"
        size="sm"
        loading={upload.isPending}
        onClick={() => input.current?.click()}
        data-cy="device-image-upload"
      >
        {t("detail.image.upload")}
      </Button>
    </Flex>
  );
}

function DeviceNameForm(props: DeviceInfoPanelProps) {
  const {
    t,
    rename,
    setDraft,
    isTaken,
    setIsTaken,
    value,
    isTooLong,
    canSave,
    handleSubmit,
  } = useDeviceNameFormController(props);

  return (
    <chakra.form onSubmit={handleSubmit} noValidate px="4" py="4">
      <Flex align="flex-start" gap="2" maxW="640px">
        <Box flex="1" minW={0}>
          <FormField
            label={t("create.nameLabel")}
            helperText={t("create.nameHelper")}
            value={value}
            onChange={(next) => {
              setDraft(next);
              setIsTaken(false);
            }}
            error={
              isTooLong
                ? t("create.errors.nameTooLong")
                : isTaken
                  ? t("create.errors.nameTaken")
                  : undefined
            }
            autoComplete="off"
            data-cy="device-name"
          />
        </Box>
        {/* Lined up with the input, under the label. */}
        <SaveButton
          type="submit"
          mt="26px"
          flexShrink={0}
          isDirty={canSave}
          isSaving={rename.isPending}
        />
      </Flex>
    </chakra.form>
  );
}
