import { useFeature, useTagOptions } from "@/core/access/FeatureContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDisclosure } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import type { Contact } from "@/modules/contacts/domain/entities/Contact";

import { readContactFilter } from "@/modules/contacts/application/utils/contactFilters";
import { useSelectedFilterIdsQuery } from "@/modules/contacts/application/queries/useCampaignOptions";
import { useContactFilters } from "@/modules/contacts/hooks/useContactFilters";
import {
  useContactQuery,
  useContactsInfiniteQuery,
} from "@/modules/contacts/application/queries/useContacts";
import {
  useBulkContactsMutation,
  useDeleteContactMutation,
  type BulkContactsVariables,
} from "@/modules/contacts/application/mutations/useContactsMutations";
import { useTagsQuery } from "@/modules/contacts/application/queries/useTags";
import { CONTACT_EMAIL_FILTERS } from "@kacto/shared-types";

import { useNotify } from "@/shared/hooks/useNotify";

/** What the modal of a contact shows: a new one, or a saved one as its row
 *  is now. Every opening has its own number, so the form starts again from
 *  that data (an edit that was cancelled is gone). */
type Opened = { opening: number; contact: Contact | null };

/** What waits for the question before a delete. */
type PendingDelete =
  { kind: "one"; contact: Contact } | { kind: "selected"; count: number };
export function useContactsPageController() {
  const { t } = useTranslation("contacts");
  const { showSuccess, showError } = useNotify();

  const canManageTags = useFeature("TAGS");
  const canTag = useTagOptions();
  const canImport = useFeature("CONTACT_IMPORTS");
  const canReadCampaigns = useFeature("EMAIL_MARKETING");
  const [params, setParams] = useSearchParams();
  const read = readContactFilter(params);
  const knownTagIds = useSelectedFilterIdsQuery("tags", read.tagIds, canTag);
  const knownCampaignIds = useSelectedFilterIdsQuery(
    "campaigns",
    [...read.campaigns.participated, ...read.campaigns.notParticipated],
    canReadCampaigns,
  );
  const filters = useContactFilters(knownTagIds, knownCampaignIds);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  // A new first row can push a selected contact off the last loaded page
  // and close a merge or change the target of a bulk action.
  const listQuery = useContactsInfiniteQuery(
    filters.filter,
    filters.isReady,
    undefined,
    selectedIds.size === 0,
  );
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = listQuery;
  const contacts = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.contacts) ?? [],
    [listQuery.data],
  );
  const total = listQuery.data?.pages[0]?.total ?? 0;

  // Reconcile before committing the toolbar so bulk actions never target a previous filter.
  const filterKey = JSON.stringify(filters.filter);
  const [selectionScope, setSelectionScope] = useState({ filterKey, contacts });
  if (
    selectionScope.contacts !== contacts ||
    selectionScope.filterKey !== filterKey
  ) {
    setSelectionScope({ filterKey, contacts });
    if (selectedIds.size) {
      if (selectionScope.filterKey !== filterKey) {
        setSelectedIds(new Set());
      } else {
        const loaded = new Set(contacts.map(({ id }) => id));
        const kept = [...selectedIds].filter((id) => loaded.has(id));
        if (kept.length !== selectedIds.size) setSelectedIds(new Set(kept));
      }
    }
  }

  const contactModal = useDisclosure();
  // In the URL, so another screen can open it (`ROUTE_PATHS.contactTags`).

  const isManagingTags = params.get("manage") === "tags";
  const tagsQuery = useTagsQuery(
    canTag &&
      (contactModal.open ||
        (canManageTags && isManagingTags) ||
        selectedIds.size > 0),
  );
  const tags = useMemo(() => tagsQuery.data ?? [], [tagsQuery.data]);
  const setManagingTags = (isOpen: boolean) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (isOpen) next.set("manage", "tags");
        else next.delete("manage");
        return next;
      },
      { replace: true },
    );
  // Kept after the modal closes: it is still on screen while it leaves.
  const [opened, setOpened] = useState<Opened>({
    opening: 0,
    contact: null,
  });
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null,
  );
  const deleteContact = useDeleteContactMutation();
  const bulk = useBulkContactsMutation();

  const { onOpen: openContactModal } = contactModal;
  const openNew = useCallback(() => {
    setOpened((current) => ({ opening: current.opening + 1, contact: null }));
    openContactModal();
  }, [openContactModal]);
  const openContact = useCallback(
    (contact: Contact) => {
      setOpened((current) => ({ opening: current.opening + 1, contact }));
      openContactModal();
    },
    [openContactModal],
  );
  const target = params.get("contact");
  const contactId =
    target && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(target)
      ? target
      : null;
  const linked = useContactQuery(contactId);
  useEffect(() => {
    if (!target || (contactId && linked.isPending)) return;
    if (linked.data && linked.data.id === target) openContact(linked.data);
    else showError(linked.error ?? t("error.title"));
    const next = new URLSearchParams(params);
    next.delete("contact");
    setParams(next, { replace: true });
  }, [
    target,
    contactId,
    linked.data,
    linked.isPending,
    linked.error,
    openContact,
    params,
    setParams,
    showError,
    t,
  ]);

  const askDelete = useCallback(
    (contact: Contact) => setPendingDelete({ kind: "one", contact }),
    [],
  );

  const toggle = useCallback(
    (id: string) =>
      setSelectedIds((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  const toggleAll = useCallback(
    () =>
      setSelectedIds((current) =>
        contacts.length > 0 && contacts.every(({ id }) => current.has(id))
          ? new Set()
          : new Set(contacts.map(({ id }) => id)),
      ),
    [contacts],
  );
  const searchInput = useRef<HTMLInputElement>(null);
  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const runBulk = useCallback(
    (variables: Omit<BulkContactsVariables, "contactIds">) =>
      bulk.mutate(
        { ...variables, contactIds: [...selectedIds] },
        {
          onSuccess: clearSelection,
        },
      ),
    [bulk, clearSelection, selectedIds],
  );

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "selected") {
      runBulk({ action: "delete" });
      setPendingDelete(null);
      return;
    }
    const { contact } = pendingDelete;
    deleteContact.mutate(contact.id, {
      onSuccess: () => {
        showSuccess(t("form.deleted"));
        setSelectedIds((current) => {
          const next = new Set(current);
          next.delete(contact.id);
          return next;
        });
      },
      onSettled: () => setPendingDelete(null),
    });
  };

  const removeCompleted = (ids: readonly string[]) =>
    setSelectedIds((current) => {
      const done = new Set(ids);
      return new Set([...current].filter((id) => !done.has(id)));
    });
  const emailOptions = useMemo(
    () =>
      CONTACT_EMAIL_FILTERS.map((value) => ({
        value,
        label: t(`filter.emailOption.${value}`),
      })),
    [t],
  );
  return {
    t,
    canManageTags,
    canTag,
    canImport,
    canReadCampaigns,
    tagsQuery,
    tags,
    filters,
    listQuery,
    hasNextPage,
    contacts,
    total,
    selectedIds,
    removeCompleted,
    contactModal,
    isManagingTags,
    setManagingTags,
    opened,
    pendingDelete,
    setPendingDelete,
    deleteContact,
    bulk,
    openNew,
    openContact,
    askDelete,
    toggle,
    toggleAll,
    clearSelection,
    searchInput,
    finishMerge: () => {
      clearSelection();
      requestAnimationFrame(() => searchInput.current?.focus());
    },
    loadMore,
    runBulk,
    confirmDelete,
    emailOptions,
  };
}

export type ContactsView = ReturnType<typeof useContactsPageController>;
