import { memo } from "react";
import { Box, Button, chakra, Stack, Text } from "@chakra-ui/react";

import {
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
} from "@/design-system/primitives/popover";

import { FiChevronDown } from "@/design-system/foundations/icons";
import { FilterBar } from "@/design-system/navigation/FilterBar";

import { usePreviewContactSelectController } from "@/modules/email-marketing/hooks/usePreviewContactSelectController";
import type { PreviewContactSelectProps } from "@/modules/email-marketing/hooks/usePreviewContactSelectController";

/** Whose data the preview shows: the member's, or a contact's with an
 *  e-mail, searched on the server. */
export const PreviewContactSelect = memo(function PreviewContactSelect(
  props: PreviewContactSelectProps,
) {
  const {
    value,
    onChange,
    t,
    open,
    setOpen,
    search,
    setSearch,
    debounced,
    contacts,
    rows,
    close,
    options,
  } = usePreviewContactSelectController(props);

  return (
    <PopoverRoot
      open={open}
      onOpenChange={({ open: next }) => (next ? setOpen(true) : close())}
      positioning={{ placement: "bottom-end" }}
      lazyMount
      unmountOnExit
    >
      <PopoverTrigger asChild>
        <Button
          size="xs"
          variant="ghost"
          flexShrink={0}
          data-cy="email-preview-contact"
        >
          {t("variables.previewWith", {
            name: value?.name || value?.email || t("variables.me"),
          })}
          <FiChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent p="0" w="280px" overflow="hidden" portalled={false}>
        <Box p="2" borderBottomWidth="1px" borderColor="border.subtle">
          <FilterBar
            size="sm"
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("newCampaign.contactsSearch")}
          />
        </Box>
        <Stack
          role="listbox"
          aria-label={t("variables.previewContact")}
          gap="0"
          p="1"
          maxH="240px"
          overflowY="auto"
        >
          {options.map((option) => (
            <chakra.button
              key={option.id}
              type="button"
              role="option"
              aria-selected={option.contact?.id === value?.id}
              px="2"
              py="1.5"
              textAlign="start"
              borderRadius="7px"
              cursor="pointer"
              _hover={{ bg: "bg.hover" }}
              _focusVisible={{ bg: "bg.hover", outline: "none" }}
              onClick={() => {
                onChange(option.contact);
                close();
              }}
            >
              <Text fontSize="sm" fontWeight="500" truncate>
                {option.name || option.email}
              </Text>
              {option.email ? (
                <Text fontSize="xs" color="text.muted" truncate>
                  {option.email}
                </Text>
              ) : null}
            </chakra.button>
          ))}
          {debounced && rows.length === 0 && !contacts.isFetching ? (
            <Text px="2" py="2" fontSize="sm" color="text.muted">
              {t("variables.noContacts")}
            </Text>
          ) : null}
        </Stack>
      </PopoverContent>
    </PopoverRoot>
  );
});
