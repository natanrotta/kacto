import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { PICKER_SEARCH_MAX_LENGTH } from "@kacto/shared-types";
import { memo } from "react";
import { Button, chakra, Flex, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import { FiFileText } from "@/design-system/foundations/icons";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";

import { templatesPath } from "@/modules/templates/utils/templatesPath";
import type { MessageTemplate } from "@/modules/templates/domain/entities/Template";
import { useTemplatePickerListController } from "@/modules/templates/hooks/useTemplatePickerListController";
import type { TemplatePickerListProps } from "@/modules/templates/hooks/useTemplatePickerListController";

/** The templates that can be sent now. */
export function TemplatePickerList(props: TemplatePickerListProps) {
  const {
    deviceId,
    onSelect,
    t,
    tc,
    navigate,
    data,
    isLoading,
    isError,
    refetch,
    debouncedSearch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    search,
    setSearch,
    sendable,
    found,
  } = useTemplatePickerListController(props);
  const phase = useLoadingPhase(isLoading && !data);

  if (
    phase === "ready" &&
    !isError &&
    sendable.length === 0 &&
    !hasNextPage &&
    !search &&
    !debouncedSearch
  ) {
    return (
      <EmptyState
        icon={FiFileText}
        title={t("picker.empty.title")}
        description={t("picker.empty.description")}
        actionLabel={t("picker.empty.action")}
        onAction={() => navigate(templatesPath(deviceId))}
        size="sm"
      />
    );
  }

  return (
    <Stack gap={3}>
      <FilterBar
        maxLength={PICKER_SEARCH_MAX_LENGTH}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("searchPlaceholder")}
      />
      {phase !== "ready" ? (
        <DelayedSkeleton phase={phase}>
          <SectionCardSkeleton lines={3} />
        </DelayedSkeleton>
      ) : isError && !data ? (
        <EmptyState
          icon={FiFileText}
          title={t("error.title")}
          description={t("error.description")}
          actionLabel={tc("actions.retry")}
          onAction={() => void refetch()}
          size="sm"
        />
      ) : found.length === 0 && hasNextPage ? null : found.length === 0 ? (
        <EmptyState
          icon={FiFileText}
          title={t("noResults.title")}
          description={t("noResults.description")}
          size="sm"
        />
      ) : (
        <Flex as="ul" listStyleType="none" direction="column" gap={2}>
          {found.map((template) => (
            <li key={template.id}>
              <TemplateOption template={template} onSelect={onSelect} />
            </li>
          ))}
        </Flex>
      )}
      {phase === "ready" && hasNextPage && (
        <Button
          data-cy="templates-more"
          size="sm"
          variant="ghost"
          loading={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchNextPageError
            ? tc("actions.retry")
            : tc("searchSelect.loadMore")}
        </Button>
      )}
    </Stack>
  );
}

interface TemplateOptionProps {
  template: MessageTemplate;
  onSelect: (template: MessageTemplate) => void;
}

const TemplateOption = memo(function TemplateOption({
  template,
  onSelect,
}: TemplateOptionProps) {
  const { t } = useTranslation("templates");
  return (
    <chakra.button
      type="button"
      onClick={() => onSelect(template)}
      display="block"
      w="full"
      textAlign="left"
      p={3}
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="lg"
      cursor="pointer"
      transition="background-color 150ms ease, border-color 150ms ease"
      _hover={{ bg: "bg.hover", borderColor: "border.strong" }}
      _focusVisible={{
        outline: "2px solid",
        outlineColor: "border.focus",
        outlineOffset: "1px",
      }}
    >
      <Text textStyle="label" color="text.primary" wordBreak="break-all">
        {template.name}
      </Text>
      <Text textStyle="caption" color="text.muted">
        {template.language}
        {" · "}
        {t(`category.${template.category}`, {
          defaultValue: template.category,
        })}
      </Text>
      <Text textStyle="caption" color="text.secondary" lineClamp={2} mt={1}>
        {template.body}
      </Text>
    </chakra.button>
  );
});
