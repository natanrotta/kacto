import { FilterBar } from "@/design-system/navigation/FilterBar";
import { Button, IconButton, Stack, Text, Skeleton } from "@chakra-ui/react";
import {
  QUICK_TEXT_LIMITS,
  PICKER_SEARCH_MAX_LENGTH,
  type QuickTextDTO,
} from "@kacto/shared-types";
import { FiEdit2, FiPlus, FiTrash2 } from "@/design-system/foundations/icons";
import { DataTable } from "@/design-system/data/DataTable";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { FormField } from "@/design-system/forms/FormField";
import { TextAreaField } from "@/design-system/forms/TextAreaField";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import {
  useQuickTextsPanelController,
  useQuickTextEditor,
} from "@/modules/conversations/hooks/useQuickTextsPanelController";

export function QuickTextsPanel() {
  const {
    t,
    search,
    setSearch,
    query,
    editing,
    setEditing,
    deleting,
    setDeleting,
    remove,
    items,
  } = useQuickTextsPanelController();
  return (
    <>
      <SettingsHeader section="quick-texts">
        <Button size="sm" onClick={() => setEditing(null)}>
          <FiPlus />
          {t("quick.create")}
        </Button>
      </SettingsHeader>
      <Stack gap="3">
        <FilterBar
          size="sm"
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("quick.search")}
          maxLength={PICKER_SEARCH_MAX_LENGTH}
        />
        {query.isPending ? (
          <Skeleton h="20" />
        ) : query.isError && !query.data ? (
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common:actions.retry")}
          </Button>
        ) : !items.length ? (
          <Text color="text.muted" py="6" textAlign="center">
            {t(search ? "quick.noMatch" : "quick.empty")}
          </Text>
        ) : null}
        {items.length > 0 && (
          <DataTable
            ariaLabel={t("quick.listLabel")}
            rows={items}
            getRowId={(item) => item.id}
            minWidth="620px"
            rowHeight="64px"
            actionsWidth="84px"
            columns={[
              {
                key: "title",
                header: t("quick.title"),
                render: (item) => (
                  <Text truncate fontWeight="medium">
                    {item.title}
                  </Text>
                ),
              },
              {
                key: "shortcut",
                header: t("quick.shortcut"),
                render: (item) => (
                  <Text
                    truncate
                    color="text.brand"
                    bg="bg.brand.subtle"
                    borderRadius="md"
                    px="2"
                    py="0.5"
                  >
                    /{item.shortcut}
                  </Text>
                ),
              },
              {
                key: "body",
                header: t("quick.body"),
                width: "minmax(0,2fr)",
                render: (item) => (
                  <Text lineClamp={2} overflowWrap="anywhere" title={item.body}>
                    {item.body}
                  </Text>
                ),
              },
            ]}
            renderRowActions={(item) => (
              <>
                <IconButton
                  variant="ghost"
                  size="xs"
                  aria-label={t("quick.edit")}
                  onClick={() => setEditing(item)}
                >
                  <FiEdit2 />
                </IconButton>
                <IconButton
                  variant="ghost"
                  size="xs"
                  aria-label={t("quick.delete")}
                  onClick={() => setDeleting(item)}
                >
                  <FiTrash2 />
                </IconButton>
              </>
            )}
          />
        )}
        {query.hasNextPage && (
          <LoadMoreFooter
            failed={query.isFetchNextPageError}
            retryAt={retryDeadline(query)}
            isLoading={query.isFetching}
            onLoadMore={() =>
              void query.fetchNextPage({ cancelRefetch: false })
            }
          />
        )}
      </Stack>
      {editing !== undefined && (
        <QuickTextEditor item={editing} close={() => setEditing(undefined)} />
      )}
      <ConfirmDialog
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting)
            remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
        }}
        title={t("quick.delete")}
        description={t("quick.confirm", { title: deleting?.title })}
        confirmLabel={t("quick.delete")}
        isLoading={remove.isPending}
      />
    </>
  );
}

function QuickTextEditor({
  item,
  close,
}: {
  item: QuickTextDTO | null;
  close: () => void;
}) {
  const {
    t,
    title,
    setTitle,
    shortcut,
    changeShortcut,
    body,
    setBody,
    save,
    disabled,
    submit,
    error,
  } = useQuickTextEditor(item, close);
  return (
    <AppModal
      isOpen
      onClose={close}
      title={t(item ? "quick.edit" : "quick.create")}
      primaryActionLabel={t("quick.save")}
      onPrimaryAction={submit}
      isPrimaryDisabled={disabled}
      isPrimaryLoading={save.isPending}
      isLocked={save.isPending}
    >
      <Stack gap="4">
        <FormField
          label={t("quick.title")}
          value={title}
          onChange={setTitle}
          maxLength={QUICK_TEXT_LIMITS.title}
          autoFocus
        />
        <FormField
          label={t("quick.shortcut")}
          startElement="/"
          value={shortcut}
          onChange={changeShortcut}
          maxLength={QUICK_TEXT_LIMITS.shortcut}
          error={error}
          autoComplete="off"
        />
        <TextAreaField
          label={t("quick.body")}
          value={body}
          onChange={setBody}
          rows={5}
          maxLength={QUICK_TEXT_LIMITS.body}
        />
      </Stack>
    </AppModal>
  );
}
