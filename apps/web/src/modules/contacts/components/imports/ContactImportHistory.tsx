import { useLoadingPhase } from "@/design-system/motion";
import { ContactImportError } from "./ContactImportError";
import { retryDeadline } from "@/core/errors/AppError";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";

import { Box, IconButton, Skeleton, Table, Text } from "@chakra-ui/react";

import { FiList, FiTrash2 } from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { StatusBadge, type StatusTone } from "@/design-system/data/StatusBadge";
import { formatDateTime } from "@/shared/utils/date/date";
import type { ContactImportStatus } from "@/modules/contacts/domain/entities/ContactImport";

import { ContactImportResultSummary } from "@/modules/contacts/components/imports/ContactImportResultSummary";
import { useContactImportHistoryController } from "@/modules/contacts/hooks/useContactImportHistoryController";
import type { ContactImportHistoryProps } from "@/modules/contacts/hooks/useContactImportHistoryController";

const SKELETON_ROWS = 5;
const COLUMN_COUNT = 5;

const TONES: Record<ContactImportStatus, StatusTone> = {
  PENDING: "neutral",
  PROCESSING: "info",
  COMPLETED: "success",
  FAILED: "error",
  CANCELED: "neutral",
};

/** The imports already made, the most recent first. */
export function ContactImportHistory(props: ContactImportHistoryProps) {
  const {
    onImportNew,
    t,
    imports,
    isLoading,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    error,
    errorUpdatedAt,
    isError,
    refetch,
    fetchNextPage,
    blocked,
    remove,
    target,
    setTarget,
  } = useContactImportHistoryController(props);
  const phase = useLoadingPhase(isLoading);

  if (phase === "ready" && isError && imports.length === 0) {
    return (
      <EmptyState
        icon={FiList}
        title={t("common:errors.somethingWentWrong")}
        description={t("common:errors.loadError")}
        actionLabel={t("common:actions.retry")}
        actionDisabled={blocked || isFetching}
        onAction={() => void refetch()}
      />
    );
  }
  if (phase === "ready" && imports.length === 0) {
    return (
      <EmptyState
        icon={FiList}
        title={t("import.history.empty.title")}
        description={t("import.history.empty.body")}
        actionLabel={t("import.history.empty.action")}
        onAction={onImportNew}
      />
    );
  }

  const handleDelete = async () => {
    if (!target) return;
    try {
      await remove.mutateAsync(target.id);
    } catch {
      // The mutation's toast says it.
    } finally {
      setTarget(null);
    }
  };

  return (
    <>
      <Box
        bg="bg.surface"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="xl"
        overflowX="auto"
        data-cy="contact-import-history"
      >
        <Table.Root
          size="sm"
          w="100%"
          minW="560px"
          css={{ tableLayout: "fixed" }}
        >
          <colgroup>
            <col style={{ width: "34%" }} />
            <col style={{ width: "16%" }} />
            <col style={{ width: "22%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "8%" }} />
          </colgroup>
          <Table.Header position="sticky" top={0} zIndex={1} bg="bg.surface">
            <Table.Row>
              <Table.ColumnHeader fontSize="2xs" py={3}>
                {t("import.history.columns.file")}
              </Table.ColumnHeader>
              <Table.ColumnHeader fontSize="2xs" py={3}>
                {t("import.history.columns.status")}
              </Table.ColumnHeader>
              <Table.ColumnHeader fontSize="2xs" py={3}>
                {t("import.history.columns.result")}
              </Table.ColumnHeader>
              <Table.ColumnHeader fontSize="2xs" py={3}>
                {t("import.history.columns.date")}
              </Table.ColumnHeader>
              <Table.ColumnHeader
                fontSize="2xs"
                py={3}
                aria-label={t("import.history.columns.actions")}
              />
            </Table.Row>
          </Table.Header>
          <Table.Body
            aria-busy={phase !== "ready"}
            opacity={phase === "pending" ? 0 : 1}
          >
            {phase !== "ready"
              ? Array.from({ length: SKELETON_ROWS }, (_, row) => (
                  <Table.Row key={row}>
                    {Array.from({ length: COLUMN_COUNT }, (__, cell) => (
                      <Table.Cell key={cell} py={3}>
                        <Skeleton h="14px" w="70%" borderRadius="sm" />
                      </Table.Cell>
                    ))}
                  </Table.Row>
                ))
              : imports.map((item) => (
                  <Table.Row
                    key={item.id}
                    _hover={{ bg: "bg.hover" }}
                    data-cy="contact-import-history-row"
                  >
                    <Table.Cell py={3}>
                      <Text
                        fontSize="xs"
                        color="text.primary"
                        lineClamp={1}
                        title={item.fileName}
                      >
                        {item.fileName}
                      </Text>
                    </Table.Cell>
                    <Table.Cell py={3}>
                      <StatusBadge
                        status={TONES[item.status]}
                        label={t(`import.history.status.${item.status}`)}
                        isPending={item.status === "PROCESSING"}
                      />
                    </Table.Cell>
                    <Table.Cell py={3}>
                      {item.status === "FAILED" ? (
                        <Text
                          fontSize="xs"
                          color="status.error.fg"
                          whiteSpace="normal"
                        >
                          <ContactImportError item={item} />
                        </Text>
                      ) : (
                        <ContactImportResultSummary
                          counters={item.counters}
                          compact
                        />
                      )}
                    </Table.Cell>
                    <Table.Cell py={3}>
                      <Text
                        fontSize="xs"
                        color="text.secondary"
                        whiteSpace="nowrap"
                      >
                        {formatDateTime(item.createdAt)}
                      </Text>
                    </Table.Cell>
                    <Table.Cell py={3} textAlign="right">
                      {item.status !== "PROCESSING" ? (
                        <IconButton
                          aria-label={t("import.history.delete.action")}
                          size="xs"
                          variant="ghost"
                          color="status.error.fg"
                          _hover={{ bg: "status.error.bg" }}
                          onClick={() => setTarget(item)}
                          data-cy="contact-import-history-delete"
                        >
                          <FiTrash2 />
                        </IconButton>
                      ) : null}
                    </Table.Cell>
                  </Table.Row>
                ))}
          </Table.Body>
        </Table.Root>
        {hasNextPage ? (
          <LoadMoreFooter
            failed={isFetchNextPageError}
            retryAt={retryDeadline({ error, errorUpdatedAt })}
            isLoading={isFetching}
            onLoadMore={() => void fetchNextPage()}
          />
        ) : null}
      </Box>

      <ConfirmDialog
        isOpen={target !== null}
        onClose={() => setTarget(null)}
        onConfirm={() => void handleDelete()}
        title={t("import.history.delete.title")}
        description={t("import.history.delete.body", {
          file: target?.fileName ?? "",
        })}
        confirmLabel={t("import.history.delete.confirm")}
        cancelLabel={t("import.history.delete.keep")}
        isLoading={remove.isPending}
      />
    </>
  );
}
