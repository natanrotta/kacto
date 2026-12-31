import { useEffect, useRef, useState } from "react";
import { useBreakpointValue } from "@chakra-ui/react";

import { useTranslation } from "react-i18next";
import type { KnowledgeFile } from "@kacto/shared-types";

import { useConfirm } from "@/shared/hooks/useConfirm";

import { useKnowledgeQuery } from "@/modules/knowledge/application/queries/useKnowledge";

export function useKnowledgeFilesController({ account }: { account: string }) {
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
  } = useKnowledgeQuery(account);
  const confirm = useConfirm();
  const [upload, setUpload] = useState<
    Pick<KnowledgeFile, "id" | "name"> | "new"
  >();
  const sending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      sending.current?.abort();
      sending.current = null;
    },
    [account],
  );
  function closeUpload() {
    sending.current?.abort();
    sending.current = null;
    setUpload(undefined);
  }
  function sendFile(file: File) {
    if (!upload || sending.current || save.isPending) return;
    const request = new AbortController();
    sending.current = request;
    save.mutate(
      {
        file,
        id: upload === "new" ? undefined : upload.id,
        signal: request.signal,
      },
      {
        onSuccess: () => {
          if (sending.current === request) setUpload(undefined);
        },
        onSettled: () => {
          if (sending.current === request) sending.current = null;
        },
      },
    );
  }
  const compact = useBreakpointValue({ base: true, md: false });
  const busy = save.isPending || remove.isPending || retry.isPending;
  const selected = files.data?.items.find(
    (file) => file.id === confirm.pendingId,
  );
  const { isOpen, cancel } = confirm;
  useEffect(() => {
    if (isOpen && !selected) cancel();
  }, [isOpen, selected, cancel]);
  return {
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
  };
}
