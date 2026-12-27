import { KnowledgeSandbox } from "./KnowledgeSandbox";
import { memo, useCallback, useRef } from "react";
import {
  Box,
  Button,
  Flex,
  Icon,
  IconButton,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  KNOWLEDGE_FORMATS,
  KNOWLEDGE_MAX_BYTES,
  type KnowledgeFile,
} from "@pingo/shared-types";
import {
  FiDownload,
  FiFileText,
  FiRefreshCw,
  FiTrash2,
  FiUploadCloud,
} from "@/shared/components/icons";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";
import { useConfirm } from "@/shared/hooks/useConfirm";
import { useNotify } from "@/shared/hooks/useNotify";
import { formatFileSize } from "@/shared/utils/fileType";
import { useKnowledge } from "../application/query/useKnowledge";

const accept = Object.keys(KNOWLEDGE_FORMATS)
  .map((format) => "." + format)
  .join(",");
const tones = {
  pending: "neutral",
  processing: "info",
  ready: "success",
  text_only: "info",
  failed: "error",
} as const;
interface RowProps {
  file: KnowledgeFile;
  busy: boolean;
  onReplace: (id: string) => void;
  onDownload: (file: KnowledgeFile) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
}

const KnowledgeRow = memo(function KnowledgeRow({
  file,
  busy,
  onReplace,
  onDownload,
  onRemove,
  onRetry,
}: RowProps) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  return (
    <Flex
      as="li"
      gap="3"
      align="center"
      wrap="wrap"
      px="4"
      py="3.5"
      borderBottomWidth="1px"
      borderColor="border.subtle"
      _last={{ borderBottomWidth: 0 }}
    >
      <Icon as={FiFileText} color="text.muted" boxSize="5" />
      <Stack flex="1 1 220px" minW={0} gap="1">
        <Text
          fontSize="sm"
          fontWeight="medium"
          color="text.primary"
          overflowWrap="anywhere"
        >
          {file.name}
        </Text>
        <Flex gap="2" align="center" wrap="wrap">
          <StatusBadge
            status={tones[file.status]}
            label={t(file.status)}
            isPending={file.status === "processing"}
          />
          <Text fontSize="xs" color="text.muted">
            {formatFileSize(file.size)}
            {file.chunks > 0 && " · " + t("chunks", { count: file.chunks })}
          </Text>
        </Flex>
        {file.failure && (
          <Text fontSize="xs" color="status.error.fg">
            {t(file.failure)}
          </Text>
        )}
      </Stack>
      <Flex gap="1" align="center" ms="auto" wrap="wrap">
        {(file.status === "failed" || file.status === "text_only") && (
          <Button
            size="xs"
            variant="outline"
            disabled={busy}
            onClick={() => onRetry(file.id)}
          >
            <FiRefreshCw />
            {t("retry")}
          </Button>
        )}
        <Button
          size="xs"
          variant="ghost"
          disabled={busy}
          onClick={() => onReplace(file.id)}
        >
          {t("replace")}
        </Button>
        <IconButton
          size="xs"
          variant="ghost"
          aria-label={t("download")}
          title={t("download")}
          onClick={() => onDownload(file)}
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
          onClick={() => onRemove(file.id)}
        >
          <FiTrash2 />
        </IconButton>
      </Flex>
    </Flex>
  );
});

export function KnowledgePanel({
  account,
  canManage,
}: {
  account: string;
  canManage: boolean;
}) {
  return (
    <Stack gap="6">
      <KnowledgeSandbox canManage={canManage} />
      {canManage && <KnowledgeFiles account={account} />}
    </Stack>
  );
}

function KnowledgeFiles({ account }: { account: string }) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  const { files, save, remove, retry, download, page, setPage } =
    useKnowledge(account);
  const confirm = useConfirm();
  const { showError } = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const replacing = useRef<string | undefined>(undefined);
  const choose = useCallback((id?: string) => {
    replacing.current = id;
    input.current?.click();
  }, []);
  const upload = useCallback(() => choose(), [choose]);
  const busy = save.isPending || remove.isPending || retry.isPending;
  const selected = files.data?.data.find(
    (file) => file.id === confirm.pendingId,
  );

  if (files.isLoading) return <Skeleton height="180px" />;
  if (!files.data)
    return (
      <EmptyState
        title={t("loadError")}
        description={t("check")}
        actionLabel={t("retry")}
        onAction={() => void files.refetch()}
      />
    );
  return (
    <Stack gap="4" pe={{ base: "7", lg: "9" }}>
      <input
        type="file"
        hidden
        accept={accept}
        ref={input}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (
            file.size > KNOWLEDGE_MAX_BYTES ||
            !file.size ||
            !accept
              .split(",")
              .some((ext) => file.name.toLowerCase().endsWith(ext))
          ) {
            showError(null, t("formats"));
            return;
          }
          save.mutate({ file, id: replacing.current });
        }}
      />
      {files.data.data.length === 0 && page === 1 ? (
        <EmptyState
          icon={FiFileText}
          title={t("empty")}
          description={t("formats")}
          actionLabel={t("upload")}
          actionDisabled={busy}
          onAction={upload}
        />
      ) : (
        <>
          <Flex gap="3" align="center" justify="space-between" wrap="wrap">
            <Text fontSize="sm" color="text.secondary" flex="1 1 240px">
              {t("formats")}
            </Text>
            <Button
              size="sm"
              onClick={upload}
              loading={save.isPending}
              disabled={busy}
            >
              <FiUploadCloud />
              {t("upload")}
            </Button>
          </Flex>
          <Box
            as="ul"
            listStyleType="none"
            borderWidth="1px"
            borderColor="border.subtle"
            borderRadius="lg"
            aria-live="polite"
          >
            {files.data.data.map((file) => (
              <KnowledgeRow
                key={file.id}
                file={file}
                busy={busy}
                onReplace={choose}
                onDownload={download.mutate}
                onRemove={confirm.requestConfirm}
                onRetry={retry.mutate}
              />
            ))}
          </Box>
          {(page > 1 || files.data.meta.totalPages > 1) && (
            <Flex gap="3" justify="end" align="center">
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
      <ConfirmDialog
        isOpen={confirm.isOpen}
        onClose={confirm.cancel}
        title={t("confirm", { name: selected?.name })}
        description={t("consequence")}
        confirmLabel={t("remove")}
        onConfirm={() => confirm.confirm(remove.mutate)}
      />
    </Stack>
  );
}
