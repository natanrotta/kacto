import { useCallback, useEffect, useState } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { ErrorCodes } from "@pingo/shared-types";
import { AppError } from "@/core/errors/AppError";
import { useAuth } from "@/modules/auth";
import { useTagsQuery } from "@/modules/contacts";
import type {
  Pipeline,
  PipelineGroup,
} from "@/modules/pipeline/domain/entities/Pipeline";

import {
  usePipelineDetailQuery,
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
  | { kind: "import" };

type Opened = Opening & { opening: number };

type PendingDelete =
  | { kind: "group"; group: PipelineGroup }
  | { kind: "origin"; origin: Pipeline };

export const isPipelineMissing = (error: unknown): boolean =>
  error instanceof AppError && error.code === ErrorCodes.PIPELINE_NOT_FOUND;
export function usePipelinePageController() {
  const { t } = useTranslation("pipeline");
  const { showSuccess } = useNotify();
  const isAdmin = useAuth().user?.active?.role === "ADMIN";
  const navigate = useNavigate();
  const invalidateGroups = useInvalidatePipelineGroups();
  const { pipelineId } = useParams<{ pipelineId?: string }>();
  const groupsQuery = usePipelineGroupsQuery();

  const detailQuery = usePipelineDetailQuery(pipelineId);
  const deleteGroup = useDeletePipelineGroupMutation();
  const deletePipeline = useDeletePipelineMutation();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null,
  );

  const tagsQuery = useTagsQuery(
    opened?.kind === "deal" ||
      opened?.kind === "import" ||
      opened?.kind === "webhooks",
  );
  const groups = groupsQuery.data;
  const detail = detailQuery.data;

  // `/pipeline` opens an origin as soon as the groups are known. It waits
  // for a read in flight: an origin just deleted may still be in the cache.
  useEffect(() => {
    if (pipelineId || !groups || groupsQuery.isFetching) return;
    const id = pickOrigin(groups, readLastPipelineId());
    if (id) navigate(pipelinePath(id), { replace: true });
  }, [pipelineId, groups, groupsQuery.isFetching, navigate]);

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
    const { origin } = pendingDelete;
    deletePipeline.mutate(origin.id, {
      onSuccess: () => {
        showSuccess(t("deleteOrigin.done"));
        if (origin.id === pipelineId) {
          rememberPipelineId(null);
          navigate(pipelinePath(), { replace: true });
        }
      },
      onSettled: () => setPendingDelete(null),
    });
  };

  const hasOrigins =
    groups?.some((group) => group.pipelines.length > 0) ?? false;
  return {
    t,
    isAdmin,
    navigate,
    pipelineId,
    groupsQuery,
    tagsQuery,
    detailQuery,
    deleteGroup,
    deletePipeline,
    opened,
    setOpened,
    pendingDelete,
    setPendingDelete,
    groups,
    detail,
    open,
    createDeal,
    confirmDelete,
    hasOrigins,
  };
}
