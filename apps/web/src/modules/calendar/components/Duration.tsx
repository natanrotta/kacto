import { useState, type ReactNode } from "react";
import { Flex, Stack, Text } from "@chakra-ui/react";
import { CALENDAR_DURATIONS } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { NumberField } from "@/design-system/forms/NumberField";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
export function Duration({
  value,
  onChange,
  action,
}: {
  action?: ReactNode;
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation("calendar");
  const [custom, setCustom] = useState(
    () => !CALENDAR_DURATIONS.some((n) => n === value),
  );
  return (
    <Stack gap="1.5">
      <Text srOnly={custom} fontSize="sm" fontWeight="medium">
        {t("duration")}
      </Text>
      <Flex wrap="wrap" gap={{ base: "1", sm: "2" }} align="end">
        <SegmentedControl
          ariaLabel={t("duration")}
          value={custom ? "custom" : String(value)}
          options={[
            ...CALENDAR_DURATIONS.map((n) => ({
              value: String(n),
              label: String(n),
            })),
            { value: "custom", label: t("custom") },
          ]}
          onChange={(key) => {
            setCustom(key === "custom");
            if (key !== "custom") onChange(Number(key));
          }}
        />
        {(custom || action) && (
          <Flex align="end" flex="1" gap="2" minW="min-content">
            {custom && (
              <Stack w="28" flexShrink={0}>
                <NumberField
                  label={t("duration")}
                  min={1}
                  max={1439}
                  value={value}
                  onChange={onChange}
                />
              </Stack>
            )}
            {action}
          </Flex>
        )}
      </Flex>
    </Stack>
  );
}
