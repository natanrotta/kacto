import { FieldError } from "@/design-system/forms/FieldError";
import { RoundCheck } from "@/design-system/forms/RoundCheck";
import { retryDeadline } from "@/core/errors/AppError";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";

import { Box, chakra, Flex, Text } from "@chakra-ui/react";

import {
  CampaignsFilterMenu,
  TagChip,
  TagsFilterMenu,
} from "@/modules/contacts";

import { FilterBar } from "@/design-system/navigation/FilterBar";
import { useCampaignAudiencePickerController } from "@/modules/email-marketing/hooks/useCampaignAudiencePickerController";
import type { CampaignAudiencePickerProps } from "@/modules/email-marketing/hooks/useCampaignAudiencePickerController";

/**
 * Step 2 of a new campaign: the contacts with an e-mail, found by name, tags
 * and the campaigns they were (or were not) in, each ticked by hand, or every
 * contact of the filter at once ("Selecionar todos").
 */
export function CampaignAudiencePicker(props: CampaignAudiencePickerProps) {
  const {
    filter,
    error,
    t,
    tags,
    campaignOptions,
    list,
    contacts,
    total,
    picked,
    isAll,
    isAllChecked,
    changeFilter,
    toggleTag,
    toggleContact,
    selectAll,
    count,
  } = useCampaignAudiencePickerController(props);

  return (
    // The list fills what the modal leaves under the filters and scrolls
    // inside; the filters, the header and the notes stay in view.
    <Flex
      direction="column"
      gap="3"
      flex="1"
      minH="0"
      data-cy="email-audience-picker"
    >
      <Flex gap="2" wrap="wrap" align="center">
        <Box flex="1" minW="220px">
          <FilterBar
            searchValue={filter.search}
            onSearchChange={(search) => changeFilter({ ...filter, search })}
            searchPlaceholder={t("newCampaign.contactsSearch")}
          />
        </Box>
        <TagsFilterMenu
          tags={tags}
          tagIds={filter.tagIds}
          tagMatch={filter.tagMatch}
          onToggle={toggleTag}
          onMatchChange={(tagMatch) => changeFilter({ ...filter, tagMatch })}
          onClear={() => changeFilter({ ...filter, tagIds: [] })}
          portalled={false}
        />
        <CampaignsFilterMenu
          campaigns={campaignOptions}
          value={filter.campaigns}
          onChange={(value) => changeFilter({ ...filter, campaigns: value })}
          dataCy="email-audience-campaigns-filter"
          portalled={false}
        />
      </Flex>

      <Box
        display="flex"
        flexDirection="column"
        flex="1"
        minH="160px"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="lg"
        overflow="hidden"
      >
        <Flex
          align="center"
          justify="space-between"
          gap="3"
          px="4"
          py="2.5"
          bg="bg.sunken"
          borderBottomWidth="1px"
          borderColor="border.subtle"
        >
          <chakra.button
            type="button"
            display="flex"
            alignItems="center"
            gap="3"
            fontSize="sm"
            fontWeight="500"
            role="checkbox"
            aria-checked={isAllChecked}
            disabled={total === 0}
            _disabled={{ opacity: 0.5, cursor: "not-allowed" }}
            onClick={selectAll}
            data-cy="email-audience-select-all"
          >
            <RoundCheck checked={isAllChecked} />
            {t("newCampaign.selectAll", { count: total })}
          </chakra.button>
          <Text
            fontSize="sm"
            color="text.secondary"
            data-cy="email-audience-count"
          >
            {t("newCampaign.selected", { count })}
          </Text>
        </Flex>

        <Box
          flex="1"
          minH="0"
          overflowY="auto"
          data-cy="email-audience-contacts"
        >
          {contacts.length === 0 && !list.isPending ? (
            <Text px="4" py="6" fontSize="sm" color="text.muted">
              {t("newCampaign.noContacts")}
            </Text>
          ) : null}
          {contacts.map((contact) => {
            const isChecked = isAll || picked.has(contact.id);
            return (
              <chakra.button
                key={contact.id}
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                aria-label={contact.name}
                disabled={isAll}
                display="flex"
                alignItems="center"
                gap="3"
                w="full"
                px="4"
                py="2.5"
                textAlign="left"
                borderBottomWidth="1px"
                borderColor="border.subtle"
                _hover={{ bg: "bg.hover" }}
                _disabled={{ cursor: "default", _hover: { bg: "transparent" } }}
                onClick={() => toggleContact(contact.id)}
                data-cy="email-audience-row"
              >
                <RoundCheck checked={isChecked} />
                <Flex direction="column" minW={0} flex="1">
                  <Text fontSize="sm" fontWeight="500" truncate>
                    {contact.name}
                  </Text>
                  <Text fontSize="xs" color="text.muted" truncate>
                    {contact.email}
                  </Text>
                </Flex>
                <Flex
                  gap="1"
                  flexShrink={1}
                  minW={0}
                  justify="flex-end"
                  wrap="wrap"
                  maxW="45%"
                >
                  {contact.tags.slice(0, 3).map((tag) => (
                    <TagChip key={tag.id} label={tag.label} color={tag.color} />
                  ))}
                </Flex>
              </chakra.button>
            );
          })}
          {list.hasNextPage ? (
            <LoadMoreFooter
              failed={list.isFetchNextPageError}
              retryAt={retryDeadline(list)}
              isLoading={list.isFetching || list.isPlaceholderData}
              onLoadMore={() => void list.fetchNextPage()}
            />
          ) : null}
        </Box>
      </Box>

      {isAll ? (
        <Text fontSize="xs" color="text.muted">
          {t("newCampaign.allOfFilter", { count: total })}
        </Text>
      ) : (
        <Text fontSize="xs" color="text.muted">
          {t("newCampaign.onlyWithEmail")}
        </Text>
      )}
      {error ? <FieldError fontSize="sm">{error}</FieldError> : null}
    </Flex>
  );
}
