import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useBulkMutation } from "@/shared/hooks/useBulkMutation";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  CustomFieldValues,
  RecordCustomFields,
  RecordKind,
} from "@/modules/custom-fields/domain/entities/CustomField";

/** What links, unlinks, updates, takes out a field and answers: each write
 *  brings the record back. */
export function useRecordCustomFieldsMutations(
  kind: RecordKind,
  recordId: string | null,
) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  const queryKey = queryKeys.customFields.record(kind, recordId ?? "");
  const id = recordId ?? "";
  const shared = {
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSuccess: (record: RecordCustomFields) => {
      queryClient.setQueryData(queryKey, record);
      // Answering or hiding a field may move a record in or out of the results.
      void queryClient.invalidateQueries({
        predicate: (query) => Boolean(query.meta?.fieldFilter),
      });
    },
    onError: (error: unknown) => {
      handleError(error);
      // A template changed or deleted meanwhile: show what there is now.
      void queryClient.invalidateQueries({ queryKey });
    },
  };
  const link = useMutation({
    mutationFn: (templateId: string) =>
      repositories.customFields.linkTemplate(kind, id, templateId),
    ...shared,
  });
  const unlink = useMutation({
    mutationFn: (templateId: string) =>
      repositories.customFields.unlinkTemplate(kind, id, templateId),
    ...shared,
  });
  const saveValues = useMutation({
    mutationFn: (values: CustomFieldValues) =>
      repositories.customFields.saveValues(kind, id, values),
    ...shared,
  });
  const upgrade = useMutation({
    mutationFn: (templateId: string) =>
      repositories.customFields.upgradeTemplate(kind, id, templateId),
    ...shared,
  });
  const hideField = useMutation({
    mutationFn: (field: { templateId: string; fieldId: string }) =>
      repositories.customFields.hideField(
        kind,
        id,
        field.templateId,
        field.fieldId,
      ),
    ...shared,
  });
  return { link, unlink, upgrade, hideField, saveValues };
}

export function useBulkTemplateMutation(
  kind: RecordKind,
  action: "link" | "unlink",
) {
  return useBulkMutation((templateId: string, batch) =>
    repositories.customFields.bulkTemplate(kind, templateId, action, batch),
  );
}
