import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Button, Stack, Text, Skeleton } from "@chakra-ui/react";

import { AppModal } from "@/design-system/overlays/AppModal";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { FiLink, FiUnlink } from "@/design-system/foundations/icons";

import { TemplateChoice } from "@/modules/custom-fields/components/TemplateChoice";
import { useBulkTemplateModalController } from "@/modules/custom-fields/hooks/useBulkTemplateModalController";
import type { Props } from "@/modules/custom-fields/hooks/useBulkTemplateModalController";

export function BulkTemplateModal(props: Props) {
  const {
    kind,
    ids,
    onClose,
    onDone,
    t,
    search,
    setSearch,
    chosen,
    choose,
    query,
    active,
    offered,
    selected,
    mutation,
    unlink,
  } = useBulkTemplateModalController(props);
  const phase = useLoadingPhase(query.isPending);

  return (
    <AppModal
      isOpen
      onClose={onClose}
      isLocked={mutation.isPending}
      title={t(unlink ? "bulk.unlink" : "record.link")}
      description={t(`bulk.${kind}`, { count: ids.size })}
      maxW="520px"
      scrollBehavior="inside"
      primaryActionLabel={t(
        unlink ? "record.confirmUnlink.confirm" : "record.linkConfirm",
      )}
      primaryActionIcon={unlink ? <FiUnlink /> : <FiLink />}
      isPrimaryDisabled={phase !== "ready" || !selected}
      isPrimaryLoading={mutation.isPending}
      onPrimaryAction={() => {
        if (!selected) return;
        mutation.mutate(
          { input: selected.id, ids: [...ids] },
          {
            onSuccess: (_, submitted) => {
              onDone(submitted.ids);
              onClose();
            },
          },
        );
      }}
    >
      <Stack gap="3" inert={mutation.isPending}>
        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("record.search")}
        />
        {phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack gap="2">
              <Text role="status">{t("bulk.loading")}</Text>
              <Skeleton h="12" />
              <Skeleton h="12" />
            </Stack>
          </DelayedSkeleton>
        ) : query.isError ? (
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("loadError.retry")}
          </Button>
        ) : offered.length ? (
          offered.map((template) => (
            <TemplateChoice
              key={template.id}
              template={template}
              selected={chosen === template.id}
              full={false}
              onToggle={() =>
                choose(chosen === template.id ? undefined : template.id)
              }
            />
          ))
        ) : (
          <Text fontSize="sm" color="text.muted">
            {t(active.length ? "panel.noResults" : "panel.empty.title")}
          </Text>
        )}
        {unlink ? (
          <Text fontSize="sm" color="text.secondary">
            {t("record.confirmUnlink.description")}
          </Text>
        ) : null}
      </Stack>
    </AppModal>
  );
}
