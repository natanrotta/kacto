import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";

import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";

import type {
  ContactImport,
  ContactImportMapping,
} from "@/modules/contacts/domain/entities/ContactImport";
import { CURRENT } from "@/modules/contacts/application/queries/useContactImports";
import { refreshImported } from "@/modules/contacts/application/queries/useContactImports";

/** Sends the CSV; the step says what went wrong. */
export function useUploadContactImportMutation() {
  return useMutation({
    mutationFn: ({
      file,
      onProgress,
    }: {
      file: File;
      onProgress: (ratio: number) => void;
    }) => repositories.contactImports.upload(file, { onProgress }),
  });
}

/** Starts it: the widget follows it at once. */
export function useStartContactImportMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({
      id,
      mapping,
    }: {
      id: string;
      mapping: ContactImportMapping;
    }) => repositories.contactImports.start(id, mapping),
    onSuccess: (started) => {
      queryClient.setQueryData<ContactImport | null>(CURRENT, started);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contactImports.history(),
      });
    },
    onError: (error) => handleError(error),
  });
}

export function useCancelContactImportMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.contactImports.cancel(id),
    onSuccess: (ended) => {
      if (ended) queryClient.setQueryData<ContactImport | null>(CURRENT, ended);
      refreshImported(queryClient);
    },
    onError: (error) => handleError(error),
  });
}

export function useDeleteContactImportMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.contactImports.remove(id),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contactImports.history(),
      });
      // The widget does not keep telling of one that is gone.
      queryClient.setQueryData<ContactImport | null>(CURRENT, (current) =>
        current?.id === id ? null : current,
      );
    },
    onError: (error) => handleError(error),
  });
}
