import { usePipelineNavigation } from "../application/queries/usePipelineNavigation";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { useCallback, useEffect, useState } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { ErrorCodes } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { useAuth } from "@/modules/auth";
import { useTagsQuery } from "@/modules/contacts";
import type {
  Pipeline,
  PipelineGroup,
} from "@/modules/pipeline/domain/entities/Pipeline";

import {
  usePipelineDetailQuery,
  usePipelineRetirement,
  useInvalidatePipelineGroups,
  usePipelineGroupsQuery,
} from "@/modules/pipeline/application/queries/usePipeline";
import {
  useDeletePipelineMutation,
  useDeletePipelineGroupMutation,
} from "@/modules/pipeline/application/mutations/usePipelineMutations";
import {
  readLastPipelineId,
  rememberPipelineId,
} from "@/modules/pipeline/utils/lastPipeline";
import { pickOrigin } from "@/modules/pipeline/utils/originSelection";
import { pipelinePath } from "@/modules/pipeline/utils/pipelinePath";

import { useNotify } from "@/shared/hooks/useNotify";

/** What a modal shows; every opening has its own number, so the form starts
 *  again from that data. */
type Opening =
  | { kind: "group"; group: PipelineGroup | null }
  | { kind: "origin"; origin: Pipeline | null; groupId?: string }
  | { kind: "stages" }
  | { kind: "webhooks" }
  | { kind: "deal"; stageId?: string }
  | { kind: "months" }
  | { kind: "import" };

type Opened = Opening & { opening: number };

type PendingDelete =
  | { kind: "group"; group: PipelineGroup }
  | { kind: "origin"; origin: Pipeline; destination?: string };

export const isPipelineMissing = (error: unknown): boolean =>
  error instanceof AppError && error.code === ErrorCodes.PIPELINE_NOT_FOUND;
export function usePipelinePageController() {
  const { t } = useTranslation("pipeline");
  const { showSuccess } = useNotify();
  const isAdmin = useAuth().user?.active?.role === "ADMIN";
  const navigate = useNavigate();
  const invalidateGroups = useInvalidatePipelineGroups();
  const { pipelineId } = useParams<{ pipelineId?: string }>();
  const [search, setSearch] = useState("");
  const term = useDebounce(search.trim(), 250);
  const groupsQuery = usePipelineNavigation();
  const matching = usePipelineNavigation(term, !!term);
  const visible = term ? matching : groupsQuery;

  const detailQuery = usePipelineDetailQuery(pipelineId);
  const deleteGroup = useDeletePipelineGroupMutation();
  const deletePipeline = useDeletePipelineMutation();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null,
  );

  const retirement = usePipelineRetirement(
    pendingDelete?.kind === "origin" ? pendingDelete.origin.id : undefined,
  );
  const tagsQuery = useTagsQuery(
    opened?.kind === "deal" ||
      opened?.kind === "import" ||
      opened?.kind === "webhooks",
  );
  const groups = groupsQuery.data;
  const editor = usePipelineGroupsQuery(
    !!groupsQuery.hasNextPage &&
      (pendingDelete?.kind === "origin" ||
        (!!opened && ["origin", "deal", "webhooks"].includes(opened.kind))),
  );
  const options = groupsQuery.hasNextPage ? editor.data : groups;
  const detail = detailQuery.data;

  // `/pipeline` opens an origin as soon as the groups are known. It waits
  // for a read in flight: an origin just deleted may still be in the cache.
  useEffect(() => {
    if (pipelineId || !groups || groupsQuery.isFetching) return;
    const last = readLastPipelineId();
    const id =
      groupsQuery.hasNextPage && last ? last : pickOrigin(groups, last);
    if (!id && groupsQuery.hasNextPage && !groupsQuery.isError) {
      void groupsQuery.loadMore();
      return;
    }
    if (id) navigate(pipelinePath(id), { replace: true });
  }, [pipelineId, groups, groupsQuery, navigate]);

  useEffect(() => {
    if (detail) rememberPipelineId(detail.pipeline.id);
  }, [detail]);

  // An origin that is gone (deleted elsewhere, an old link): another opens.
  useEffect(() => {
    if (!pipelineId || !isPipelineMissing(detailQuery.error)) return;
    rememberPipelineId(null);
    void invalidateGroups();
    navigate(pipelinePath(), { replace: true });
  }, [pipelineId, detailQuery.error, invalidateGroups, navigate]);

  const open = useCallback((next: Opening) => {
    setOpened((previous) => ({
      ...next,
      opening: (previous?.opening ?? 0) + 1,
    }));
  }, []);
  const createDeal = useCallback(
    (stageId: string) => open({ kind: "deal", stageId }),
    [open],
  );

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "group") {
      deleteGroup.mutate(pendingDelete.group.id, {
        onSuccess: () => showSuccess(t("deleteGroup.done")),
        // The hook says why in a toast; the dialog never stays over a group
        // that may be gone already.
        onSettled: () => setPendingDelete(null),
      });
      return;
    }
    const { origin, destination } = pendingDelete;
    if (!retirement.data || retirement.isFetching || !isAdmin) return;
    deletePipeline.mutate(
      {
        id: origin.id,
        approval: {
          revision: retirement.data.revision,
          ...(destination && destination !== "trash" && { destination }),
        },
      },
      {
        onSuccess: () => {
          showSuccess(t("deleteOrigin.done"));
          if (origin.id === pipelineId) {
            rememberPipelineId(null);
            navigate(pipelinePath(), { replace: true });
          }
        },
        onSettled: () => setPendingDelete(null),
      },
    );
  };

  const hasOrigins =
    !!detail || !!groups?.some((group) => group.pipelines.length > 0);
  return {
    t,
    isAdmin,
    navigate,
    pipelineId,
    groupsQuery,
    setSearch,
    visible,
    options,
    tagsQuery,
    detailQuery,
    deleteGroup,
    deletePipeline,
    opened,
    setOpened,
    pendingDelete,
    retirement,
    setPendingDelete,
    groups,
    detail,
    open,
    createDeal,
    confirmDelete,
    hasOrigins,
  };
}
