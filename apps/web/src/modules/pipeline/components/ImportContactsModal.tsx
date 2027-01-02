import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { contactDetailOf } from "@/modules/pipeline/utils/contactPicker";
import { RoundCheck } from "@/design-system/forms/RoundCheck";
import { retryDeadline } from "@/core/errors/AppError";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";

import { Box, chakra, Flex, Stack, Text, Skeleton } from "@chakra-ui/react";

import { MAX_CONTACTS_PER_BATCH } from "@kacto/shared-types";
import { Checkbox } from "@/design-system/primitives/checkbox";
import { TagChip, TagDot, TagsFilterMenu } from "@/modules/contacts";

import { FiUsers } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";

import { FilterBar } from "@/design-system/navigation/FilterBar";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";

import { ContactLine } from "@/modules/pipeline/components/ContactLine";
import { useImportContactsModalController } from "@/modules/pipeline/hooks/useImportContactsModalController";
import type { ImportContactsModalProps } from "@/modules/pipeline/hooks/useImportContactsModalController";

/** The tags a row shows; the rest is a "+N". */
const ROW_TAGS = 2;

/**
 * Contacts of the base into the origin, each a new open deal at the top of the
 * stage picked: the ones checked, or every contact the search and tags match
 * (the server also rejects selections over the limit).
 */
export function ImportContactsModal(props: ImportContactsModalProps) {
  const {
    isOpen,
    onClose,
    detail,
    tags,
    t,
    openStages,
    stageId,
    setStageId,
    search,
    setSearch,
    tagIds,
    setTagIds,
    picked,
    setPicked,
    everyone,
    setEveryone,
    contacts,
    rows,
    total,
    importDeals,
    count,
    isFull,
    isSettling,
    toggle,
    toggleTag,
    submit,
  } = useImportContactsModalController(props);
  const phase = useLoadingPhase(isOpen && contacts.isPending);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("deals.import.title", { origin: detail.pipeline.name })}
      description={t("deals.import.description", {
        group: detail.group.name,
        origin: detail.pipeline.name,
      })}
      size="xl"
      height="min(760px, 88dvh)"
      isBodyFlush
      isBodyFill
      primaryActionLabel={t("deals.import.submit", { count })}
      primaryActionIcon={<FiUsers aria-hidden />}
      onPrimaryAction={submit}
      isPrimaryLoading={importDeals.isPending}
      isPrimaryDisabled={
        phase !== "ready" ||
        count === 0 ||
        count > MAX_CONTACTS_PER_BATCH ||
        isSettling
      }
      footerLeft={
        <Text
          fontSize="sm"
          fontWeight={count === 0 ? "medium" : "semibold"}
          color={count === 0 ? "text.secondary" : "text.primary"}
          data-cy="pipeline-import-count"
        >
          {t("deals.import.selected", { count })}
        </Text>
      }
    >
      <Stack
        gap="4"
        px="6"
        pt="4"
        pb="4"
        borderBottomWidth="1px"
        borderColor="border.subtle"
      >
        <Stack gap="1.5" minW={0}>
          <Text fontSize="sm" fontWeight="medium" color="text.secondary">
            {t("deals.import.stage")}
          </Text>
          {/* The stages as the status of a new deal: one track, many by scroll. */}
          <Box
            overflowX="auto"
            minW={0}
            // Room for the focus ring: the scroll would clip it.
            p="1"
            m="-1"
            css={{ scrollbarWidth: "none" }}
          >
            <SegmentedControl<string>
              value={stageId}
              onChange={setStageId}
              ariaLabel={t("deals.import.stage")}
              isFitted={openStages.length <= 4}
              options={openStages.map((stage) => ({
                value: stage.id,
                label: stage.name,
                icon: <TagDot color={stage.color} />,
              }))}
            />
          </Box>
        </Stack>
        <Flex gap="2" align="center">
          <Box flex="1" minW={0}>
            <FilterBar
              size="md"
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder={t("deals.import.search")}
            />
          </Box>
          <TagsFilterMenu
            tags={tags}
            tagIds={tagIds}
            onToggle={toggleTag}
            onClear={() => setTagIds([])}
            portalled={false}
          />
        </Flex>
      </Stack>
      <Flex align="center" justify="space-between" gap="2" px="6" pt="4" pb="2">
        <Checkbox
          size="sm"
          colorPalette="brand"
          checked={everyone}
          disabled={total === 0}
          onCheckedChange={() => {
            setEveryone((value) => !value);
            setPicked(new Set());
          }}
          data-cy="pipeline-import-all"
        >
          {t("deals.import.selectAll", { count: total })}
        </Checkbox>
        {(everyone && total > MAX_CONTACTS_PER_BATCH) || isFull ? (
          <Text fontSize="xs" color="text.muted">
            {t("deals.import.limit", { max: MAX_CONTACTS_PER_BATCH })}
          </Text>
        ) : null}
      </Flex>
      <Stack
        as="ul"
        flex="1"
        minH={0}
        overflowY="auto"
        gap="0"
        px="3"
        pb="2"
        listStyleType="none"
        aria-label={t("deals.import.list")}
        data-cy="pipeline-import-list"
      >
        {phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack gap="2" aria-hidden>
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} h="12" />
              ))}
            </Stack>
          </DelayedSkeleton>
        ) : rows.length === 0 ? (
          <Flex justify="center" align="center" flex="1">
            <Text fontSize="sm" color="text.muted">
              {t("deals.create.noContacts")}
            </Text>
          </Flex>
        ) : (
          rows.map((row) => {
            const checked = everyone || picked.has(row.id);
            // With "everyone", the filter picks: rows are not unchecked one by one.
            const isDisabled = everyone || (!checked && isFull);
            return (
              <Box as="li" key={row.id}>
                <chakra.button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={[row.name, contactDetailOf(row)]
                    .filter(Boolean)
                    .join(", ")}
                  disabled={isDisabled}
                  display="flex"
                  alignItems="center"
                  gap="3"
                  w="full"
                  px="3"
                  py="2.5"
                  borderRadius="lg"
                  textAlign="start"
                  bg={checked ? "bg.subtle" : undefined}
                  transition="background-color 0.15s"
                  _hover={{ bg: "bg.subtle" }}
                  _disabled={{ cursor: "default" }}
                  _focusVisible={{
                    outline: "2px solid",
                    outlineColor: "border.focus",
                    outlineOffset: "-2px",
                  }}
                  onClick={() => toggle(row.id)}
                >
                  <ContactLine contact={row} />
                  <Flex gap="1" flexShrink={0} align="center">
                    {row.tags.slice(0, ROW_TAGS).map((tag) => (
                      <TagChip
                        key={tag.id}
                        label={tag.label}
                        color={tag.color}
                      />
                    ))}
                    {row.tags.length > ROW_TAGS ? (
                      <Text fontSize="xs" color="text.muted">
                        +{row.tags.length - ROW_TAGS}
                      </Text>
                    ) : null}
                  </Flex>
                  <Box ms="1">
                    <RoundCheck checked={checked} size="md" />
                  </Box>
                </chakra.button>
              </Box>
            );
          })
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
    </AppModal>
  );
}
