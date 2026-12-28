import { Badge, Box, Flex, HStack, Table, Text } from "@chakra-ui/react";

import { SelectField } from "@/design-system/forms/SelectField";
import { type ContactImportField } from "@/modules/contacts/domain/entities/ContactImport";
import {
  isIdentifierField,
  setColumnField,
} from "@/modules/contacts/utils/contactImport";
import { useContactImportMappingStepController } from "@/modules/contacts/hooks/useContactImportMappingStepController";
import type { ContactImportMappingStepProps } from "@/modules/contacts/hooks/useContactImportMappingStepController";

/** The lines of the file the preview shows. */
const PREVIEW_ROWS = 3;

/** Each column of the file → a field of the contact, with a preview. */
export function ContactImportMappingStep(props: ContactImportMappingStepProps) {
  const {
    headers,
    previewRows,
    mapping,
    onChange,
    t,
    options,
    previewColumns,
  } = useContactImportMappingStepController(props);

  return (
    <Flex direction="column" gap={5} align="stretch">
      <Text fontSize="sm" color="text.secondary">
        {t("import.mapping.subtitle")}
      </Text>

      <Box
        borderWidth="1px"
        borderColor="border.default"
        borderRadius="lg"
        overflow="hidden"
      >
        <Flex
          align="center"
          gap={4}
          px={4}
          py={2}
          bg="bg.muted"
          borderBottomWidth="1px"
          borderColor="border.default"
          fontSize="xs"
          fontWeight="500"
          color="text.muted"
          textTransform="uppercase"
          letterSpacing="wider"
        >
          <Box flex="1">{t("import.mapping.csvColumn")}</Box>
          <Box flex="1">{t("import.mapping.field")}</Box>
        </Flex>
        {headers.map((header) => {
          const field = mapping[header];
          return (
            <Flex
              key={header}
              align="center"
              gap={4}
              px={4}
              py={3}
              borderTopWidth="1px"
              borderColor="border.subtle"
              _first={{ borderTopWidth: 0 }}
              data-cy="contact-import-mapping-row"
            >
              <HStack flex="1" gap={2} minW={0}>
                <Text fontWeight="500" color="text.primary" lineClamp={1}>
                  {header}
                </Text>
                {field && isIdentifierField(field) ? (
                  <Badge
                    bg="bg.brand.subtle"
                    color="text.brand"
                    fontWeight="500"
                  >
                    {t("import.mapping.identifierHint")}
                  </Badge>
                ) : null}
                {!field ? (
                  <Badge
                    bg="status.neutral.bg"
                    color="text.secondary"
                    fontWeight="500"
                    flexShrink={0}
                    data-cy="contact-import-ignore-badge"
                  >
                    {t("import.mapping.ignore")}
                  </Badge>
                ) : null}
              </HStack>
              <Box flex="1">
                <SelectField
                  controlSize="sm"
                  aria-label={t("import.mapping.fieldFor", { column: header })}
                  value={field ?? ""}
                  options={options}
                  onChange={(value) =>
                    onChange(
                      setColumnField(
                        mapping,
                        header,
                        value as ContactImportField | "",
                      ),
                    )
                  }
                />
              </Box>
            </Flex>
          );
        })}
      </Box>

      <Box>
        <Text fontSize="sm" fontWeight="500" color="text.primary" mb={2}>
          {t("import.mapping.previewTitle")}
        </Text>
        {previewColumns.length === 0 ? (
          <Text fontSize="sm" color="text.muted">
            {t("import.mapping.previewEmpty")}
          </Text>
        ) : (
          <Box
            borderWidth="1px"
            borderColor="border.default"
            borderRadius="lg"
            overflowX="auto"
          >
            <Table.Root size="sm">
              <Table.Header bg="bg.muted">
                <Table.Row>
                  {previewColumns.map(({ field }) => (
                    <Table.ColumnHeader key={field} color="text.muted">
                      {t(`import.fields.${field}`)}
                    </Table.ColumnHeader>
                  ))}
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {previewRows.slice(0, PREVIEW_ROWS).map((row, index) => (
                  <Table.Row key={index}>
                    {previewColumns.map(({ field, sourceIndex }) => (
                      <Table.Cell key={field} color="text.primary">
                        {row[sourceIndex] ?? ""}
                      </Table.Cell>
                    ))}
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Box>
        )}
      </Box>
    </Flex>
  );
}
