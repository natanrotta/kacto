import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ContactBulkAction } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";

import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import { refreshRefusedTemplates } from "@/modules/custom-fields";
import type {
  CreateContactInput,
  UpdateContactInput,
} from "@/modules/contacts/domain/entities/Contact";

/** Which contacts a change touched: none read on its own yet (a new one),
 *  these, or any (a run of a bulk action). */
type Touched = "none" | readonly string[] | "any";

/** A change of contacts moves the counts of the tags too, and the chats show
 *  their contact's name and tags. Not awaited by the mutations: with many
 *  pages loaded the refetch is slow, and the change itself is already done. */
function useRefreshContacts() {
  const queryClient = useQueryClient();
  return (touched: Touched) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.contacts.lists() }),
      ...(touched === "any"
        ? [
            queryClient.invalidateQueries({
              queryKey: queryKeys.contacts.details(),
            }),
          ]
        : touched === "none"
          ? []
          : touched.map((id) =>
              queryClient.invalidateQueries({
                queryKey: queryKeys.contacts.detail(id),
              }),
            )),
      queryClient.invalidateQueries({ queryKey: queryKeys.tags.list() }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.allChats(),
      }),
    ]);
}

/** The drawer says a refusal beside its field, or in a toast
 *  (`contactErrorOf`). */
export function useCreateContactMutation() {
  const refresh = useRefreshContacts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateContactInput) =>
      repositories.contacts.create(input),
    onError: (error) => refreshRefusedTemplates(queryClient, error),
    onSuccess: () => {
      void refresh("none");
    },
  });
}

/** No `onError`: the drawer owns it, like `useCreateContact`. */
export function useUpdateContactMutation() {
  const refresh = useRefreshContacts();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateContactInput }) =>
      repositories.contacts.update(id, input),
    onSuccess: (_contact, { id }) => {
      void refresh([id]);
    },
  });
}

export function useDeleteContactMutation() {
  const refresh = useRefreshContacts();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.contacts.delete(id),
    onSuccess: (_result, id) => {
      void refresh([id]);
    },
    onError: (error) => handleError(error),
  });
}

export interface BulkContactsVariables {
  contactIds: string[];
  action: ContactBulkAction;
  tagId?: string;
}

export function useBulkContactsMutation() {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    retry: false,
    mutationFn: (input: BulkContactsVariables) =>
      repositories.contacts.bulk(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.bulkOperations });
    },
    onError: (error) => handleError(error),
  });
}
