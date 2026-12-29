import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  CreateTemplateInput,
  CustomFieldTemplateDetail,
  UpdateTemplateInput,
} from "@/modules/custom-fields/domain/entities/CustomField";
import { invalidateTemplates } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";

/** From what the API answered: how the last one ended is of the past. */
const followRollout = (
  queryClient: QueryClient,
  template: CustomFieldTemplateDetail,
) =>
  queryClient.setQueryData(
    queryKeys.customFields.progress(template.id),
    template,
  );

/** Who has the template as it is about to be saved: contacts arrive while it
 *  is being written. */
export function useReadTemplateUsageMutation() {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.customFields.getTemplate(id),
    onError: (error) => handleError(error),
  });
}

export function useSaveCustomFieldTemplateMutation(id: string | null) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: CreateTemplateInput | UpdateTemplateInput) =>
      id === null
        ? repositories.customFields.createTemplate(input)
        : repositories.customFields.updateTemplate(
            id,
            input as UpdateTemplateInput,
          ),
    onSuccess: (template) => {
      followRollout(queryClient, template);
      return invalidateTemplates(queryClient);
    },
    onError: (error) => handleError(error),
  });
}

/** Out of use and off every record, or back. */
export function useArchiveCustomFieldTemplateMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({ id, isArchived }: { id: string; isArchived: boolean }) =>
      repositories.customFields.archiveTemplate(id, isArchived),
    onSuccess: () => invalidateTemplates(queryClient),
    onError: (error) => handleError(error),
  });
}

/** The last version of a template to every record that has it. */
export function useApplyCustomFieldTemplateMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.customFields.applyTemplate(id),
    onSuccess: (template) => followRollout(queryClient, template),
    onError: (error) => handleError(error),
  });
}

export function useDeleteCustomFieldTemplateMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.customFields.deleteTemplate(id),
    onSuccess: () => invalidateTemplates(queryClient),
    onError: (error) => handleError(error),
  });
}
