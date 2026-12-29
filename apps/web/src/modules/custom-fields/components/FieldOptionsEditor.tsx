import { FieldError } from "@/design-system/forms/FieldError";

import {
  Box,
  chakra,
  Flex,
  IconButton,
  Input,
  Stack,
  Text,
} from "@chakra-ui/react";

import {
  MAX_CUSTOM_FIELD_LABEL_LENGTH,
  MAX_CUSTOM_FIELD_OPTIONS,
} from "@pingo/shared-types";
import { removeOption } from "@/modules/custom-fields/utils/templateDraft";
import { FiPlus, FiX } from "@/design-system/foundations/icons";
import { useFieldOptionsEditorController } from "@/modules/custom-fields/hooks/useFieldOptionsEditorController";
import type { FieldOptionsEditorProps } from "@/modules/custom-fields/hooks/useFieldOptionsEditorController";

export function FieldOptionsEditor(props: FieldOptionsEditorProps) {
  const {
    field,
    onChange,
    label,
    setLabel,
    t,
    input,
    list,
    setPasteError,
    full,
    duplicate,
    limit,
    feedback,
    add,
  } = useFieldOptionsEditorController(props);

  return (
    <Stack gap="1.5" role="group" aria-label={t("field.options")}>
      <Flex align="center" justify="space-between">
        <Text fontSize="sm" fontWeight="medium" color="text.secondary">
          {t("field.options")}
        </Text>
        <Text fontSize="xs" color="text.muted" textStyle="numeric">
          {field.options.length} / {MAX_CUSTOM_FIELD_OPTIONS}
        </Text>
      </Flex>
      <Box
        borderWidth="1px"
        borderColor={feedback ? "status.error.fg" : "border.default"}
        borderRadius="lg"
        _focusWithin={{ borderColor: "text.brand" }}
        transition="border-color 150ms"
      >
        {field.options.length > 0 && (
          <Flex
            ref={list}
            wrap="wrap"
            gap="1.5"
            maxH="28"
            overflowY="auto"
            p="2"
            pb="1"
          >
            {field.options.map((option, index) => (
              <Flex
                key={option.id}
                align="center"
                maxW="full"
                ps="2"
                borderRadius="md"
                bg="bg.muted"
                borderWidth="1px"
                borderColor="transparent"
                _focusWithin={{ borderColor: "text.brand", bg: "bg.surface" }}
                transition="background 150ms"
              >
                <chakra.input
                  aria-label={t("field.optionLabel", { number: index + 1 })}
                  value={option.label}
                  minW="3ch"
                  w={Math.max(3, option.label.length + 1) + "ch"}
                  maxW="22ch"
                  fontSize="sm"
                  outline="none"
                  css={{
                    "@supports (field-sizing: content)": {
                      fieldSizing: "content",
                      width: "auto",
                    },
                  }}
                  onChange={(event) =>
                    onChange({
                      ...field,
                      options: field.options.map((each) =>
                        each.id === option.id
                          ? { ...each, label: event.target.value }
                          : each,
                      ),
                    })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      input.current?.focus();
                    }
                  }}
                  maxLength={MAX_CUSTOM_FIELD_LABEL_LENGTH}
                />
                <IconButton
                  aria-label={t("field.removeOption", { label: option.label })}
                  variant="ghost"
                  size="2xs"
                  color="text.muted"
                  _hover={{ color: "status.error.fg" }}
                  onClick={() => {
                    onChange(removeOption(field, option.id));
                    setPasteError("");
                    input.current?.focus();
                  }}
                >
                  <FiX />
                </IconButton>
              </Flex>
            ))}
          </Flex>
        )}
        <Flex align="center" gap="1" pe="1">
          <Input
            ref={input}
            aria-label={t("field.newOption")}
            placeholder={full ? limit : t("field.newOption")}
            value={label}
            readOnly={full}
            bg="transparent"
            borderRadius="inherit"
            border="none"
            px="2.5"
            flex="1"
            minW="0"
            _focusVisible={{ boxShadow: "none", outline: "none" }}
            onChange={(event) => {
              setPasteError("");
              setLabel(event.target.value);
            }}
            onPaste={(event) => {
              const text = event.clipboardData.getData("text/plain");
              if (
                !/[\r\n\t]/.test(text) &&
                text.length <= MAX_CUSTOM_FIELD_LABEL_LENGTH
              )
                return;
              event.preventDefault();
              add([label, ...text.split(/[\r\n\t]+/)]);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing)
                return;
              event.preventDefault();
              if (!duplicate) add([label]);
            }}
            maxLength={MAX_CUSTOM_FIELD_LABEL_LENGTH}
            size="sm"
          />
          <IconButton
            size="2xs"
            variant="ghost"
            aria-label={t("field.addOption")}
            title={t("field.addOption")}
            color="text.brand"
            disabled={full || !label.trim() || duplicate}
            onClick={() => add([label])}
          >
            <FiPlus aria-hidden />
          </IconButton>
        </Flex>
      </Box>
      {feedback ? (
        <FieldError>{feedback}</FieldError>
      ) : (
        <Text fontSize="xs" color="text.muted">
          {t("field.optionsHint")}
        </Text>
      )}
    </Stack>
  );
}
