import { memo } from "react";
import { Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FIELD_TYPE_ICONS } from "@/modules/custom-fields";
import type { MarketplaceField } from "@/modules/marketplace/domain/entities/MarketplaceModel";

interface FieldListProps {
  fields: MarketplaceField[];
}

/** The custom fields of a model in order: the type of each, and its options. */
export const FieldList = memo(function FieldList({ fields }: FieldListProps) {
  const { t } = useTranslation(["marketplace", "customFields"]);
  return (
    <Stack
      as="ul"
      aria-label={t("fields.list")}
      data-cy="marketplace-fields"
      gap="0"
      listStyleType="none"
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="lg"
    >
      {fields.map(({ label, type, options }) => (
        <Flex
          as="li"
          key={label}
          align="flex-start"
          gap="3"
          px="3.5"
          py="2.5"
          _notFirst={{ borderTopWidth: "1px", borderColor: "border.subtle" }}
        >
          <Icon
            as={FIELD_TYPE_ICONS[type]}
            boxSize="4"
            mt="0.5"
            color="text.muted"
            aria-hidden
          />
          <Stack gap="0.5" flex="1" minW={0}>
            <Text fontSize="sm" color="text.primary">
              {label}
            </Text>
            {options ? (
              <Text textStyle="caption" color="text.muted">
                {options.join(", ")}
              </Text>
            ) : null}
          </Stack>
          <Text textStyle="caption" color="text.muted" flexShrink={0}>
            {t(`customFields:types.${type}`)}
          </Text>
        </Flex>
      ))}
    </Stack>
  );
});
