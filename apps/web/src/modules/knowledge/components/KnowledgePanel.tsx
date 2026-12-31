import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { Pagination } from "@/design-system/navigation/Pagination";
import { ToneTile } from "@/design-system/layout/ToneTile";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { Panel } from "@/design-system/layout/Panel";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { KnowledgeSandbox } from "@/modules/knowledge/components/KnowledgeSandbox";
import { KnowledgeUploadModal } from "@/modules/knowledge/components/KnowledgeUploadModal";

import { Box, Button, Flex, IconButton, Stack, Text } from "@chakra-ui/react";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { formatDateTime } from "@/shared/utils/date/date";
import { useTranslation } from "react-i18next";
import type { KnowledgeFile } from "@kacto/shared-types";
import {
  FiDownload,
  FiFileText,
  FiRefreshCw,
  FiTrash2,
  FiUploadCloud,
} from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { formatFileSize } from "@/shared/utils/file/fileType";

import { useKnowledgeFilesController } from "@/modules/knowledge/hooks/useKnowledgeFilesController";

const tones = {
  pending: "neutral",
  processing: "info",
  ready: "success",
  text_only: "info",
  failed: "error",
} as const;
function FileStatus({ file }: { file: KnowledgeFile }) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  return (
    <StatusBadge
      status={tones[file.status]}
      label={t(file.status)}
      isPending={file.status === "processing"}
    />
  );
}

export function KnowledgePanel({
  account,
  canManage,
}: {
  account: string;
  canManage: boolean;
}) {
  if (canManage) return <KnowledgeFiles account={account} />;
  return (
    <>
      <SettingsHeader section="knowledge" />
      <Panel>
        <KnowledgeSandbox />
      </Panel>
    </>
  );
}

function KnowledgeFiles(props: { account: string }) {
  const {
    t,
    files,
    save,
    remove,
    retry,
    download,
    page,
    setPage,
    search,
    changeSearch,
    term,
    confirm,
    upload,
    setUpload,
    closeUpload,
    sendFile,
    compact,
    busy,
    selected,
  } = useKnowledgeFilesController(props);
  const phase = useLoadingPhase(files.isPending, "knowledge");

  const rowBusy = busy || files.isPlaceholderData || term !== search.trim();
  const actions = (file: KnowledgeFile) => (
    <Flex gap="1" align="center" ms="auto" wrap="wrap">
      {(file.status === "failed" || file.status === "text_only") && (
        <Button
          size="xs"
          variant="outline"
          disabled={rowBusy}
          onClick={() => retry.mutate(file.id)}
        >
          <FiRefreshCw />
          {t("retry")}
        </Button>
      )}
      <Button
        size="xs"
        variant="ghost"
        disabled={rowBusy}
        onClick={() => setUpload({ id: file.id, name: file.name })}
      >
        {t("replace")}
      </Button>
      <IconButton
        size="xs"
        variant="ghost"
        aria-label={t("download")}
        title={t("download")}
        onClick={() => download.mutate(file)}
      >
        <FiDownload />
      </IconButton>
      <IconButton
        size="xs"
        variant="ghost"
        color="status.error.fg"
        aria-label={t("remove")}
        title={t("remove")}
        disabled={rowBusy}
        onClick={() => confirm.requestConfirm(file.id)}
      >
        <FiTrash2 />
      </IconButton>
    </Flex>
  );
  const columns: DataTableColumn<KnowledgeFile>[] = [
    {
      key: "file",
      header: t("file"),
      render: (file) => (
        <Stack py="3" gap="2" minW="0" w="full">
          <Flex gap="3" align="center">
            <ToneTile icon={FiFileText} tone="info" />
            <Box minW="0">
              <Text fontWeight="medium" overflowWrap="anywhere">
                {file.name}
              </Text>
              {file.failure && (
                <Text fontSize="xs" color="status.error.fg">
                  {t(file.failure)}
                </Text>
              )}
            </Box>
          </Flex>
          {compact && (
            <>
              <Flex
                align="center"
                gap="2"
                wrap="wrap"
                fontSize="xs"
                color="text.muted"
              >
                <FileStatus file={file} />
                {formatFileSize(file.size)} ·{" "}
                {t("chunks", { count: file.chunks })}
              </Flex>
              {actions(file)}
            </>
          )}
        </Stack>
      ),
    },
  ];
  if (!compact)
    columns.push(
      {
        key: "status",
        header: t("status"),
        width: "140px",
        render: (file) => <FileStatus file={file} />,
      },
      {
        key: "size",
        header: t("size"),
        width: "88px",
        render: (file) => formatFileSize(file.size),
      },
      {
        key: "chunks",
        header: t("passages"),
        width: "70px",
        align: "end",
        render: (file) => file.chunks,
      },
      {
        key: "date",
        header: t("updated"),
        width: "150px",
        align: "end",
        render: (file) => (
          <Text fontSize="xs" color="text.muted">
            {formatDateTime(file.updatedAt)}
          </Text>
        ),
      },
      {
        key: "actions",
        header: t("actions"),
        width: files.data?.items.some(
          (file) => file.status === "failed" || file.status === "text_only",
        )
          ? "310px"
          : "180px",
        align: "end",
        render: actions,
      },
    );
  return (
    <>
      <SettingsHeader section="knowledge">
        <KnowledgeSandbox canManage />
        <Button
          size="sm"
          onClick={() => setUpload("new")}
          loading={save.isPending}
          disabled={busy}
        >
          <FiUploadCloud />
          {t("upload")}
        </Button>
      </SettingsHeader>
      {upload && (
        <KnowledgeUploadModal
          replacing={upload === "new" ? undefined : upload.name}
          busy={save.isPending}
          onClose={closeUpload}
          onUpload={sendFile}
        />
      )}
      <Panel {...refreshFeedback(files.isPlaceholderData)}>
        <PanelToolbar
          maxLength={200}
          searchValue={search}
          onSearchChange={changeSearch}
          searchPlaceholder={t("search")}
        />
        {phase !== "ready" ? (
          <TableSkeleton phase={phase} columns={5} />
        ) : !files.data ? (
          <Box p="4">
            <RetryNotice
              title={t("loadError")}
              description={t("check")}
              retryLabel={t("retry")}
              onRetry={() => void files.refetch()}
            />
          </Box>
        ) : files.data.items.length === 0 && page === 1 ? (
          term ? (
            <SearchEmptyState
              title={t("noFiles")}
              onClear={() => changeSearch("")}
            />
          ) : (
            <EmptyState
              icon={FiFileText}
              title={t("empty")}
              description={t("emptyHint")}
            />
          )
        ) : (
          <>
            <DataTable
              ariaLabel={t("files")}
              columns={columns}
              rows={files.data.items}
              getRowId={(file) => file.id}
              rowHeight="60px"
              minWidth={compact ? undefined : "920px"}
            />
            {(page > 1 || files.data.totalPages > 1) && (
              <Flex
                gap="3"
                justify="end"
                align="center"
                p="3"
                borderTopWidth="1px"
                borderColor="border.subtle"
              >
                <Pagination
                  previousLabel={t("prev")}
                  nextLabel={t("next")}
                  page={files.data.page}
                  totalPages={files.data.totalPages}
                  onChange={setPage}
                  disabled={files.isFetching || files.isPlaceholderData}
                />
              </Flex>
            )}
          </>
        )}
      </Panel>
      <ConfirmDialog
        isOpen={confirm.isOpen && !!selected}
        onClose={confirm.cancel}
        title={t("confirm", { name: selected?.name })}
        description={t("consequence")}
        confirmLabel={t("remove")}
        onConfirm={() => {
          if (selected && !rowBusy) confirm.confirm(remove.mutate);
        }}
      />
    </>
  );
}
