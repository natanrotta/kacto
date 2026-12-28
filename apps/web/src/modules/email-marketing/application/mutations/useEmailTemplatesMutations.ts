import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  CreateEmailTemplateInput,
  EmailTemplate,
  UpdateEmailTemplateInput,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";

function useStoreTemplate() {
  const queryClient = useQueryClient();
  return (template: EmailTemplate) => {
    queryClient.setQueryData(
      queryKeys.emailMarketing.template(template.id),
      template,
    );
    return queryClient.invalidateQueries({
      queryKey: queryKeys.emailMarketing.templates(),
      exact: true,
    });
  };
}

/** No `onError`: the editor says a refused HTML on its field
 *  (`templateFailure`), anything else in a toast. */
export function useCreateEmailTemplateMutation() {
  const store = useStoreTemplate();
  return useMutation({
    mutationFn: (input: CreateEmailTemplateInput) =>
      repositories.emailTemplates.create(input),
    onSuccess: store,
  });
}

/** No `onError`: the editor owns it, like `useCreateEmailTemplate`. */
export function useUpdateEmailTemplateMutation() {
  const queryClient = useQueryClient();
  const store = useStoreTemplate();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: UpdateEmailTemplateInput;
    }) => repositories.emailTemplates.update(id, input),
    onSuccess: (template) => {
      // Who has nothing for each variable is counted from the template.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.emailMarketing.campaigns(),
      });
      return store(template);
    },
  });
}

export function useDeleteEmailTemplateMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.emailTemplates.delete(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({
        queryKey: queryKeys.emailMarketing.template(id),
      });
      return queryClient.invalidateQueries({
        queryKey: queryKeys.emailMarketing.templates(),
        exact: true,
      });
    },
    onError: (error) => handleError(error),
  });
}

/** A refused send (no connection, a bad key, a quota) is a toast. */
export function useSendTestEmailMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.emailTemplates.sendTest(id),
    onError: (error) => {
      handleError(error);
      // A refused key marks the connection INVALID.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.emailMarketing.connection(),
      });
    },
  });
}
