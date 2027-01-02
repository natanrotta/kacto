import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { retryDeadline } from "@/core/errors/AppError";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";

import { Box, Button, Flex, Stack, Text } from "@chakra-ui/react";

import { FiPlus } from "@/design-system/foundations/icons";
import { ContactModal } from "@/modules/contacts";

import { FilterBar } from "@/design-system/navigation/FilterBar";

import { ContactLine } from "@/modules/pipeline/components/ContactLine";
import {
  PickerField,
  PickerOption,
} from "@/modules/pipeline/components/PickerField";
import { useContactPickerController } from "@/modules/pipeline/hooks/useContactPickerController";
import type { ContactPickerProps } from "@/modules/pipeline/hooks/useContactPickerController";

/** The contact of a new deal: a field that opens the base, searched on the
 *  server and read 20 at a time as the list scrolls. */
export function ContactPicker(props: ContactPickerProps) {
  const {
    tags,
    value,
    onChange,
    isInvalid,
    t,
    canCreate,
    pending,
    draft,
    setDraft,
    open,
    setOpen,
    search,
    setSearch,
    contacts,
    rows,
  } = useContactPickerController(props);

  const failedToLoad = contacts.isError && !contacts.data;
  return (
    <>
      <PickerField
        label={t("deals.create.contact")}
        open={open}
        // Wait for the picker to restore focus before opening the dialog.
        onExitComplete={() => {
          if (pending.current === undefined) return;
          setDraft(pending.current);
          pending.current = undefined;
        }}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setSearch("");
        }}
        isInvalid={isInvalid}
        value={
          value ? (
            <ContactLine contact={value} size="xs" note={false} />
          ) : (
            <Text fontSize="sm" color="text.muted">
              {t("deals.create.contactPlaceholder")}
            </Text>
          )
        }
        data-cy="pipeline-deal-contact"
      >
        <Box p="2.5" borderBottomWidth="1px" borderColor="border.subtle">
          <FilterBar
            size="sm"
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("deals.create.contactSearch")}
          />
        </Box>
        <Stack
          role="listbox"
          aria-label={t("deals.create.contact")}
          gap="0.5"
          p="1.5"
          // About five contacts in view, the rest by scroll; never a blank band.
          minH="24"
          maxH="276px"
          overflowY="auto"
          data-cy="pipeline-deal-contact-options"
        >
          {contacts.isPending ? (
            <Flex justify="center" align="center" flex="1" minH="20">
              <LoadingIndicator size="sm" muted />
            </Flex>
          ) : failedToLoad ? (
            <LoadMoreFooter
              failed
              retryAt={retryDeadline(contacts)}
              isLoading={contacts.isFetching}
              onLoadMore={() => void contacts.refetch()}
            />
          ) : rows.length === 0 ? (
            <Flex justify="center" align="center" flex="1" minH="20">
              <Text fontSize="sm" color="text.muted">
                {t("deals.create.noContacts")}
              </Text>
            </Flex>
          ) : (
            // A contact may have any number of deals in the origin: all offered.
            rows.map((row) => (
              <PickerOption
                key={row.id}
                isSelected={row.id === value?.id}
                onSelect={() => {
                  onChange(row);
                  setOpen(false);
                  setSearch("");
                }}
              >
                <ContactLine size="sm" contact={row} />
              </PickerOption>
            ))
          )}
          {contacts.hasNextPage ? (
            <LoadMoreFooter
              failed={contacts.isFetchNextPageError}
              retryAt={retryDeadline(contacts)}
              isLoading={contacts.isFetching || contacts.isPlaceholderData}
              onLoadMore={() => void contacts.fetchNextPage()}
            />
          ) : null}
        </Stack>
        {canCreate && (
          <Box p="1" borderTopWidth="1px" borderColor="border.subtle">
            <Button
              type="button"
              variant="ghost"
              w="full"
              justifyContent="flex-start"
              onClick={() => {
                pending.current = search.trim();
                setOpen(false);
                setSearch("");
              }}
            >
              <FiPlus aria-hidden />
              {t("contacts:form.create")}
            </Button>
          </Box>
        )}
      </PickerField>
      {canCreate && draft !== undefined && (
        <ContactModal
          isOpen
          contact={null}
          tags={tags}
          areTagsLoaded={false}
          initialSearch={draft}
          onCreated={onChange}
          onClose={() => setDraft(undefined)}
        />
      )}
    </>
  );
}
