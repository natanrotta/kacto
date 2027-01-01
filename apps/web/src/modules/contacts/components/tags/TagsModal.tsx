import { useMemo, useState } from "react";
import { Box, Button, chakra, Flex, Grid, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import type { TagWithCount } from "@/modules/contacts/domain/entities/Contact";
import { TagChip } from "./TagChip";
import { TagCreateFields } from "./TagCreateFields";
import { TagRow } from "@/modules/contacts/components/tags/TagRow";

import { filterTags } from "@/modules/contacts/utils/contactTags";
import { FiPlus, FiTag } from "@/design-system/foundations/icons";
import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";
import { AppModal } from "@/design-system/overlays/AppModal";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { PageIconTile } from "@/design-system/layout/PageIconTile";

import { useTagCreateBandController } from "@/modules/contacts/hooks/useTagCreateBandController";

interface TagsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tags: TagWithCount[];
  isLoading: boolean;
}

/**
 * The tags of the account: found by name, renamed, recolored and deleted in
 * place, with a separate form for creating and previewing a tag.
 */
export function TagsModal({
  isOpen,
  onClose,
  tags,
  isLoading,
}: TagsModalProps) {
  const { t } = useTranslation("contacts");
  const [search, setSearch] = useState("");
  const shown = useMemo(() => filterTags(tags, search), [tags, search]);

  const renderList = () => {
    if (isLoading) {
      return (
        <Box px="6" py="3">
          <SectionCardSkeleton lines={4} />
        </Box>
      );
    }
    if (tags.length === 0) {
      return (
        <EmptyState
          icon={FiTag}
          title={t("tags.empty.title")}
          description={t("tags.empty.description")}
          size="sm"
        />
      );
    }
    if (shown.length === 0) {
      return (
        <EmptyState
          icon={FiTag}
          title={t("tags.noResults")}
          description={t("tags.noResultsDescription")}
          size="sm"
        />
      );
    }
    return (
      <Stack gap="0" role="list" aria-label={t("tags.title")}>
        {shown.map((tag) => (
          <Box
            key={tag.id}
            role="listitem"
            px={{ base: "3", md: "5" }}
            borderBottomWidth="1px"
            borderColor="border.subtle"
            _last={{ borderBottomWidth: 0 }}
            _hover={{ bg: "bg.subtle" }}
          >
            <TagRow tag={tag} />
          </Box>
        ))}
      </Stack>
    );
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("tags.title")}
      description={t("tags.description")}
      titleIcon={<PageIconTile icon={FiTag} />}
      maxW="820px"
      scrollBehavior="inside"
      isBodyFlush
      hideFooter
    >
      <Grid
        templateColumns={{ base: "minmax(0, 1fr)", md: "minmax(0, 1fr) 340px" }}
        data-cy="tags-modal"
      >
        <Stack gap="0" minW="0">
          <Box
            px={{ base: "3", md: "5" }}
            py="4"
            borderBottomWidth="1px"
            borderColor="border.subtle"
          >
            <FilterBar
              size="sm"
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder={t("tags.searchPlaceholder")}
              searchLabel={t("tags.searchLabel")}
            />
          </Box>
          <Box
            maxH={{
              base: "clamp(6rem, calc(min(760px, 100dvh - 4rem) - 34rem), 13rem)",
              md: "min(24rem, 50dvh)",
            }}
            overflowY="auto"
            overscrollBehavior="contain"
          >
            {renderList()}
          </Box>
        </Stack>
        <TagCreateBand />
      </Grid>
    </AppModal>
  );
}

function TagCreateBand() {
  const form = useTagCreateBandController();
  const { t, color, createTag, name, handleSubmit } = form;
  return (
    <chakra.form
      onSubmit={handleSubmit}
      noValidate
      p={{ base: "4", md: "5" }}
      borderTopWidth={{ base: "1px", md: "0" }}
      borderInlineStartWidth={{ base: "0", md: "1px" }}
      borderColor="border.subtle"
      bg="bg.subtle"
      data-cy="tag-create-form"
      aria-label={t("tags.new")}
    >
      <Stack gap="4">
        <Text fontSize="md" fontWeight="semibold">
          {t("tags.new")}
        </Text>
        <TagCreateFields form={form} placeholder={t("tags.newPlaceholder")} />
        <Flex
          gap="3"
          align="center"
          justify="space-between"
          minW="0"
          bg="bg.surface"
          p="3"
          borderRadius="lg"
          borderWidth="1px"
          borderColor="border.subtle"
          data-cy="tag-create-preview"
        >
          <Text textStyle="label" color="text.secondary">
            {t("tagCreate.preview")}
          </Text>
          <TagChip color={color} label={name || t("tagCreate.previewEmpty")} />
        </Flex>
        <Button type="submit" disabled={!name} loading={createTag.isPending}>
          <FiPlus aria-hidden />
          {t("tagCreate.create")}
        </Button>
      </Stack>
    </chakra.form>
  );
}
