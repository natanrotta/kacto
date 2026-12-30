import { refreshRefusedTemplates } from "@/modules/custom-fields";
import {
  useMutation,
  useQueryClient,
  type QueryFilters,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  PipelineDetail,
  CreatePipelineGroupInput,
  CreatePipelineInput,
  SavePipelineStagesInput,
  UpdatePipelineGroupInput,
  UpdatePipelineInput,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { useInvalidatePipelineGroups } from "@/modules/pipeline/application/queries/usePipeline";

/** The selector and the origins read show a group's name, color and emoji,
 *  and an origin's name and group: both are read again after a change. */
function useInvalidatePipeline() {
  const invalidateGroups = useInvalidatePipelineGroups();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      invalidateGroups(),
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline.details() }),
    ]);
}

/** No `onError`: the modal says a taken name beside the field. */
export function useCreatePipelineGroupMutation() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: (input: CreatePipelineGroupInput) =>
      repositories.pipeline.createGroup(input),
    onSuccess: invalidate,
  });
}

/** No `onError`: the modal owns it, like `useCreatePipelineGroup`. */
export function useUpdatePipelineGroupMutation() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: UpdatePipelineGroupInput;
    }) => repositories.pipeline.updateGroup(id, input),
    onSuccess: invalidate,
  });
}

/** Its origins move to the default group. Read again on a failure too: the
 *  group may be gone already. */
export function useDeletePipelineGroupMutation() {
  const invalidate = useInvalidatePipeline();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.pipeline.deleteGroup(id),
    onSettled: invalidate,
    onError: (error) => handleError(error),
  });
}

/** No `onError`: the modal says a taken name beside the field. */
export function useCreatePipelineMutation() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: (input: CreatePipelineInput) =>
      repositories.pipeline.createPipeline(input),
    onSuccess: (detail) => {
      queryClient.setQueryData(
        queryKeys.pipeline.detail(detail.pipeline.id),
        detail,
      );
      return invalidate();
    },
  });
}

/** No `onError`: the modal owns it, like `useCreatePipeline`. */
export function useUpdatePipelineMutation() {
  const invalidate = useInvalidatePipeline();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePipelineInput }) =>
      repositories.pipeline.updatePipeline(id, input),
    onSuccess: invalidate,
  });
}

export function useSaveCardFieldsMutation(id: string) {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (cardFields: string[]) =>
      repositories.pipeline.updatePipeline(id, { cardFields }),
    onError: (error) => {
      refreshRefusedTemplates(client, error);
      handleError(error);
    },
    onSuccess: async (pipeline) => {
      const key = queryKeys.pipeline.detail(id);
      const columns: QueryFilters = {
        queryKey: queryKeys.pipeline.deals(id),
        predicate: (query) => !!query.meta?.stageId,
      };
      await Promise.all([
        client.cancelQueries({ queryKey: key }),
        client.cancelQueries(columns),
      ]);
      client.setQueryData<PipelineDetail>(
        key,
        (detail) => detail && { ...detail, pipeline },
      );
      await client.invalidateQueries(columns);
    },
  });
}

/** No `onError`: the editor keeps its changes and says why in a toast. The
 *  board takes the stages saved at once; the selector counts them again. */
export function useSavePipelineStagesMutation() {
  const invalidateGroups = useInvalidatePipelineGroups();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: SavePipelineStagesInput;
    }) => repositories.pipeline.savePipelineStages(id, input),
    onSuccess: (detail) => {
      queryClient.setQueryData(
        queryKeys.pipeline.detail(detail.pipeline.id),
        detail,
      );
      // A deleted stage's deals went to Base: the columns change too.
      return Promise.all([
        invalidateGroups(),
        queryClient.invalidateQueries({
          queryKey: queryKeys.pipeline.deals(detail.pipeline.id),
        }),
      ]);
    },
  });
}

/** For good, with its stages and deals. Its board is not removed from the
 *  cache: the page still shows it until it leaves, and a removed query it
 *  observes would be read again (a 404). Read again on a failure too: the
 *  origin may be gone already. */
export function useDeletePipelineMutation() {
  const invalidateGroups = useInvalidatePipelineGroups();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({
      id,
      approval,
    }: {
      id: string;
      approval: import("@kacto/shared-types").RetirePipelineDTO;
    }) => repositories.pipeline.deletePipeline(id, approval),
    onSettled: () => invalidateGroups(),
    onError: (error) => handleError(error),
  });
}
