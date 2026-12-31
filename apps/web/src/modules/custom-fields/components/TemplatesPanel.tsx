import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { PICKER_SEARCH_MAX_LENGTH } from "@kacto/shared-types";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";

import {
  Box,
  Button,
  Flex,
  Link,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";

import { Link as RouterLink } from "react-router-dom";

import { templatePath } from "@/modules/custom-fields/utils/templatePath";
import {
  FiArchive,
  FiArchiveRestore,
  FiEdit2,
  FiLayoutTemplate,
  FiPlus,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { DeleteTemplateDialog } from "@/modules/custom-fields/components/DeleteTemplateDialog";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { FieldTypeFilter } from "./FieldTypeFilter";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { ToneTile } from "@/design-system/layout/ToneTile";

import { useTemplatesPanelController } from "@/modules/custom-fields/hooks/useTemplatesPanelController";

/** Configurações › Campos personalizados: the account's templates. */
export function TemplatesPanel() {
  const {
    t,
    active,
    archived,
    filter,
    setFilter,
    filtering,
    waitingForMatches,
    clearFilters,
    next,
    deleting,
    setDeleting,
    open,
    archiving,
    setArchiving,
    archive,
    setArchived,
    templates,
    search,
    setSearch,
    visible,
  } = useTemplatesPanelController();
  const displayed = waitingForMatches ? templates : visible;
  const phase = useLoadingPhase(
    active.isPending || archived.isPending,
    "custom-fields",
  );

  return (
    <>
      <SettingsHeader section="custom-fields">
        <Button asChild size="sm" data-cy="custom-template-new">
          <RouterLink to={templatePath(null)}>
            <FiPlus aria-hidden />
            {t("panel.new")}
          </RouterLink>
        </Button>
      </SettingsHeader>
      <Panel
        {...refreshFeedback(
          active.isPlaceholderData ||
            archived.isPlaceholderData ||
            waitingForMatches,
        )}
      >
        {(filtering || templates.length > 0) && (
          <PanelToolbar
            maxLength={PICKER_SEARCH_MAX_LENGTH}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("record.search")}
          >
            <FieldTypeFilter value={filter} onChange={setFilter} />
          </PanelToolbar>
        )}
        {active.isError || archived.isError ? (
          <Box p="5">
            <RetryNotice
              title={t("loadError.title")}
              description={t("loadError.description")}
              retryLabel={t("loadError.retry")}
              onRetry={() =>
                void Promise.all([active.refetch(), archived.refetch()])
              }
            />
          </Box>
        ) : phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack
              gap="3"
              p="5"
              aria-hidden
              data-cy="custom-templates-skeleton"
            >
              <Skeleton h="12" />
              <Skeleton h="12" />
              <Skeleton h="12" />
            </Stack>
          </DelayedSkeleton>
        ) : templates.length === 0 && !filtering ? (
          <EmptyState
            icon={FiLayoutTemplate}
            title={t("panel.empty.title")}
            description={t("panel.empty.description")}
          />
        ) : (
          <>
            {waitingForMatches ? null : !visible.length && filter !== "ALL" ? (
              <EmptyState
                size="sm"
                icon={FiLayoutTemplate}
                title={t("panel.noFilteredTemplates")}
                description={t("panel.filterHint")}
                actionLabel={t("panel.clearFilters")}
                onAction={clearFilters}
              />
            ) : !visible.length ? (
              <SearchEmptyState
                title={t("panel.noResults")}
                onClear={clearFilters}
              />
            ) : null}
            <Box as="ul" listStyleType="none" data-cy="custom-templates">
              {displayed.map((template, index) => (
                <Flex
                  as="li"
                  key={template.id}
                  align="center"
                  gap="3"
                  position="relative"
                  transition="background-color 150ms ease"
                  bg={template.isArchived ? "bg.muted" : undefined}
                  _hover={{ bg: "bg.hover" }}
                  px="4"
                  py="3.5"
                  borderTopWidth={index === 0 ? 0 : "1px"}
                  borderColor="border.subtle"
                >
                  <ToneTile
                    icon={template.isArchived ? FiArchive : FiLayoutTemplate}
                    tone={template.isArchived ? "neutral" : "info"}
                  />
                  <Flex
                    flex="1"
                    minW={0}
                    gap="2"
                    direction={{ base: "column", md: "row" }}
                    align={{ base: "start", md: "center" }}
                  >
                    <Box flex="1" minW={0} maxW="full">
                      <Flex align="center" columnGap="3" rowGap="1" wrap="wrap">
                        <Link
                          asChild
                          maxW="full"
                          fontSize="sm"
                          fontWeight="semibold"
                          color={
                            template.isArchived
                              ? "text.secondary"
                              : "text.primary"
                          }
                          textDecoration="none"
                          _hover={{
                            textDecoration: "none",
                            color: "text.brand",
                          }}
                          position="static"
                          _after={{
                            content: '""',
                            position: "absolute",
                            inset: 0,
                          }}
                        >
                          <RouterLink to={templatePath(template.id)}>
                            <Text as="span" truncate>
                              {template.name}
                            </Text>
                          </RouterLink>
                        </Link>
                        <Text fontSize="xs" color="text.muted">
                          {t("fields.count", {
                            count: template.fields.length,
                          })}
                        </Text>
                      </Flex>
                      <Text fontSize="xs" color="text.muted" truncate mt="0.5">
                        {template.description ||
                          template.fields
                            .map((field) => field.label)
                            .join(" · ")}
                      </Text>
                    </Box>
                    <Flex gap="1.5" wrap="wrap">
                      {template.isArchived ? (
                        <StatusBadge
                          status="warning"
                          label={t("panel.archived")}
                        />
                      ) : null}
                      {!template.isArchived && template.appliesToContacts ? (
                        <StatusBadge
                          status="info"
                          label={t("panel.contacts")}
                          hideDot
                        />
                      ) : null}
                      {!template.isArchived && template.appliesToDeals ? (
                        <StatusBadge
                          status="info"
                          label={t("panel.deals")}
                          hideDot
                        />
                      ) : null}
                      {!template.isArchived &&
                      !template.appliesToContacts &&
                      !template.appliesToDeals ? (
                        <StatusBadge
                          status="neutral"
                          label={t("panel.manual")}
                          hideDot
                        />
                      ) : null}
                    </Flex>
                  </Flex>
                  <Box position="relative">
                    <ActionMenu
                      triggerLabel={t("panel.actions", {
                        name: template.name,
                      })}
                      items={[
                        {
                          label: t("panel.edit"),
                          icon: FiEdit2,
                          onClick: () => open(template.id),
                        },
                        template.isArchived
                          ? {
                              label: t("panel.restore"),
                              icon: FiArchiveRestore,
                              onClick: () => setArchived(template.id, false),
                            }
                          : {
                              label: t("panel.archive"),
                              icon: FiArchive,
                              onClick: () => setArchiving(template),
                            },
                        {
                          label: t("panel.delete"),
                          icon: FiTrash2,
                          isDanger: true,
                          onClick: () => setDeleting(template),
                        },
                      ]}
                    />
                  </Box>
                </Flex>
              ))}
            </Box>
            {next.hasNextPage ? (
              <Button
                variant="outline"
                size="sm"
                disabled={next.isFetching || next.isPlaceholderData}
                onClick={() => void next.fetchNextPage()}
              >
                {t("common:searchSelect.loadMore")}
              </Button>
            ) : null}
          </>
        )}
      </Panel>
      <ConfirmDialog
        isOpen={archiving !== null}
        onClose={() => setArchiving(null)}
        onConfirm={() => {
          if (archiving) setArchived(archiving.id, true);
        }}
        isLoading={archive.isPending}
        isDanger={false}
        title={t("archive.title", { name: archiving?.name ?? "" })}
        description={t("archive.description")}
        confirmLabel={t("panel.archive")}
      />
      <DeleteTemplateDialog
        template={deleting}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
