import {
  Button,
  Box,
  Flex,
  IconButton,
  Stack,
  Text,
  Skeleton,
} from "@chakra-ui/react";
import {
  QUICK_TEXT_LIMITS,
  PICKER_SEARCH_MAX_LENGTH,
  type QuickTextDTO,
} from "@kacto/shared-types";
import { FiEdit2, FiPlus, FiTrash2 } from "@/design-system/foundations/icons";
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
        <FormField
          aria-label={t("quick.search")}
          placeholder={t("quick.search")}
          value={search}
          onChange={setSearch}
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
        {items.map((item) => (
          <Flex
            key={item.id}
            gap="2"
            p="4"
            borderWidth="1px"
            borderColor="border.subtle"
            borderRadius="lg"
            bg="bg.surface"
          >
            <Box flex="1" minW={0}>
              <Flex gap="2" wrap="wrap" align="center">
                <Text fontWeight="semibold" wordBreak="break-word">
                  {item.title}
                </Text>
                <Text
                  bg="bg.brand.subtle"
                  color="text.brand"
                  borderRadius="md"
                  fontSize="xs"
                  px="2"
                  py="0.5"
                  wordBreak="break-word"
                >
                  /{item.shortcut}
                </Text>
              </Flex>
              <Text
                color="text.secondary"
                fontSize="sm"
                mt="1"
                lineClamp={3}
                whiteSpace="pre-wrap"
                wordBreak="break-word"
              >
                {item.body}
              </Text>
            </Box>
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
          </Flex>
        ))}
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
