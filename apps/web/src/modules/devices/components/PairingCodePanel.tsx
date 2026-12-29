import { Button, Flex, Text } from "@chakra-ui/react";

import { FormField } from "@/design-system/forms/FormField";
import { CopyButton } from "@/design-system/actions/CopyButton";

import { usePairingCodePanelController } from "@/modules/devices/hooks/usePairingCodePanelController";
import type { PairingCodePanelProps } from "@/modules/devices/hooks/usePairingCodePanelController";

/** Pairs without a camera: the number first, then the code to type on it. */
export function PairingCodePanel(props: PairingCodePanelProps) {
  const { t, requestCode, form, handleRequest, code } =
    usePairingCodePanelController(props);

  return (
    <Flex direction="column" gap={4} w="full">
      <FormField
        label={t("pairingCode.phone")}
        placeholder="+55 11 99999-9999"
        helperText={t("pairingCode.phoneHelper")}
        inputMode="tel"
        autoFocus
        value={form.formData.phone}
        onChange={(value) => form.setField("phone", value)}
        error={form.errors.phone ? t("pairingCode.phoneInvalid") : undefined}
      />
      {code && (
        <Flex direction="column" align="center" gap={2}>
          <Flex align="center" gap={2}>
            <Text textStyle="numericLg" color="text.primary">
              {code}
            </Text>
            <CopyButton value={code} ariaLabel={t("pairingCode.copy")} />
          </Flex>
          <Text fontSize="sm" color="text.secondary" textAlign="center">
            {t("pairingCode.instructions")}
          </Text>
        </Flex>
      )}
      <Button
        alignSelf="center"
        variant={code ? "outline" : "solid"}
        loading={requestCode.isPending}
        onClick={handleRequest}
      >
        {t(code ? "pairingCode.requestAgain" : "pairingCode.request")}
      </Button>
    </Flex>
  );
}
