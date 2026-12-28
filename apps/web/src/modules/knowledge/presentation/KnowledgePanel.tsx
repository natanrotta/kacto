import { ToneTile } from "@/shared/components/ui/ToneTile";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { Panel } from "@/shared/components/ui/Panel";
import { SettingsHeader } from "@/shared/components/ui/SettingsHeader";
import { KnowledgeSandbox } from "./KnowledgeSandbox";
import { KnowledgeUploadModal } from "./KnowledgeUploadModal";
import { useState } from "react";
import {
  Box,
  Button,
  Flex,
  IconButton,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import {
  DataTable,
  type DataTableColumn,
} from "@/shared/components/ui/DataTable";
import { PanelToolbar } from "@/shared/components/ui/PanelToolbar";
import { TableSkeleton } from "@/shared/components/skeletons/TableSkeleton";
import { formatDateTime } from "@/shared/utils/date";
import { useTranslation } from "react-i18next";
import type { KnowledgeFile } from "@pingo/shared-types";
import {
  FiDownload,
  FiFileText,
  FiRefreshCw,
  FiTrash2,
  FiUploadCloud,
} from "@/shared/components/icons";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import {
  EmptyState,
  SearchEmptyState,
} from "@/shared/components/ui/EmptyState";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";
import { useConfirm } from "@/shared/hooks/useConfirm";
import { formatFileSize } from "@/shared/utils/fileType";
import { useKnowledge } from "../application/query/useKnowledge";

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

function KnowledgeFiles({ account }: { account: string }) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  const {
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
  } = useKnowledge(account);
  const confirm = useConfirm();
  const [upload, setUpload] = useState<
    Pick<KnowledgeFile, "id" | "name"> | "new"
  >();
  const compact = useBreakpointValue({ base: true, md: false });
  const busy = save.isPending || remove.isPending || retry.isPending;
  const selected = files.data?.data.find(
    (file) => file.id === confirm.pendingId,
  );

  const actions = (file: KnowledgeFile) => (
    <Flex gap="1" align="center" ms="auto" wrap="wrap">
      {(file.status === "failed" || file.status === "text_only") && (
        <Button
          size="xs"
          variant="outline"
          disabled={busy}
          onClick={() => retry.mutate(file.id)}
        >
          <FiRefreshCw />
          {t("retry")}
        </Button>
      )}
      <Button
        size="xs"
        variant="ghost"
        disabled={busy}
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
        disabled={busy}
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
        width: files.data?.data.some(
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
          onClose={() => setUpload(undefined)}
          onUpload={(file) =>
            save.mutate(
              { file, id: upload === "new" ? undefined : upload.id },
              { onSuccess: () => setUpload(undefined) },
            )
          }
        />
      )}
      <Panel>
        <PanelToolbar
          maxLength={200}
          searchValue={search}
          onSearchChange={changeSearch}
          searchPlaceholder={t("search")}
        />
        {files.isLoading ? (
          <TableSkeleton rows={3} columns={5} />
        ) : !files.data ? (
          <Box p="4">
            <RetryNotice
              title={t("loadError")}
              description={t("check")}
              retryLabel={t("retry")}
              onRetry={() => void files.refetch()}
            />
          </Box>
        ) : files.data.data.length === 0 && page === 1 ? (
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
              rows={files.data.data}
              getRowId={(file) => file.id}
              rowHeight="60px"
              minWidth={compact ? undefined : "920px"}
            />
            {(page > 1 || files.data.meta.totalPages > 1) && (
              <Flex
                gap="3"
                justify="end"
                align="center"
                p="3"
                borderTopWidth="1px"
                borderColor="border.subtle"
              >
                <Button
                  size="xs"
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t("prev")}
                </Button>
                <Text fontSize="sm">{page}</Text>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={page >= files.data.meta.totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  {t("next")}
                </Button>
              </Flex>
            )}
          </>
        )}
      </Panel>
      <ConfirmDialog
        isOpen={confirm.isOpen}
        onClose={confirm.cancel}
        title={t("confirm", { name: selected?.name })}
        description={t("consequence")}
        confirmLabel={t("remove")}
        onConfirm={() => confirm.confirm(remove.mutate)}
      />
    </>
  );
}
