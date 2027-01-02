import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { lazy, Suspense } from "react";
import { Button, Flex, Skeleton, Stack, Text } from "@chakra-ui/react";

import { MAX_CUSTOM_TEMPLATES_PER_RECORD } from "@kacto/shared-types";

import {
  FiLink,
  FiPlus,
  FiUsers,
  FiBriefcase,
} from "@/design-system/foundations/icons";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { AppModal } from "@/design-system/overlays/AppModal";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { ToneTile } from "@/design-system/layout/ToneTile";
import { TemplateChoice } from "@/modules/custom-fields/components/TemplateChoice";
import { useLinkTemplateModalController } from "@/modules/custom-fields/hooks/useLinkTemplateModalController";
import type { LinkTemplateModalProps } from "@/modules/custom-fields/hooks/useLinkTemplateModalController";

const TemplateEditor = lazy(async () => {
  const module = await import("./TemplateEditor");
  return { default: module.TemplateEditor };
});

export function LinkTemplateModal(props: LinkTemplateModalProps) {
  const {
    kind,
    isOpen,
    isLoading,
    onClose,
    onLink,
    t,
    creating,
    setCreating,
    openEditor,
    search,
    setSearch,
    setChosen,
    query,
    usable,
    available,
    picked,
    free,
    isFull,
    offered,
    toggle,
    empty,
    createFirst,
  } = useLinkTemplateModalController(props);
  const phase = useLoadingPhase(isOpen && query.isPending);

  const selection = (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("record.link")}
      titleIcon={
        <ToneTile icon={kind === "deal" ? FiBriefcase : FiUsers} tone="info" />
      }
      description={t(`record.linkHint.${kind}`)}
      size="md"
      maxW="560px"
      scrollBehavior="inside"
      isBodyFill
      isLocked={isLoading}
      primaryActionLabel={
        empty
          ? createFirst
            ? t("record.create")
            : undefined
          : picked.length > 1
            ? t("record.linkSome", { count: picked.length })
            : t("record.linkConfirm")
      }
      primaryActionIcon={
        createFirst ? <FiPlus aria-hidden /> : <FiLink aria-hidden />
      }
      isPrimaryDisabled={
        phase !== "ready" ||
        (!createFirst && (!picked.length || picked.length > free))
      }
      isPrimaryLoading={isLoading}
      onPrimaryAction={() => (createFirst ? openEditor() : onLink(picked))}
    >
      <Stack gap="3" minH="0" inert={isLoading}>
        {!empty ? (
          <Stack flexShrink={0} gap="3">
            {available.length > 0 || search ? (
              <FilterBar
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder={t("record.search")}
              />
            ) : null}
            <Flex align="center" justify="space-between" gap="2" wrap="wrap">
              <Text fontSize="xs" color="text.muted" aria-live="polite">
                {t("record.slots", {
                  free: Math.max(0, free - picked.length),
                  total: MAX_CUSTOM_TEMPLATES_PER_RECORD,
                })}
              </Text>
              <Button
                variant="ghost"
                size="xs"
                color="text.brand"
                disabled={isFull || phase !== "ready"}
                onClick={openEditor}
              >
                <FiPlus aria-hidden />
                {t("record.create")}
              </Button>
            </Flex>
          </Stack>
        ) : null}
        <Stack
          minH={0}
          overflowY="auto"
          overscrollBehavior="contain"
          p="1"
          m="-1"
          data-cy="template-choice-scroll"
        >
          {phase !== "ready" ? (
            <DelayedSkeleton phase={phase}>
              <Stack gap="2" aria-hidden>
                <Skeleton h="14" />
                <Skeleton h="14" />
              </Stack>
            </DelayedSkeleton>
          ) : query.isError ? (
            <Stack align="center" py="5">
              <Text fontSize="sm" color="text.secondary">
                {t("loadError.title")}
              </Text>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void query.refetch()}
              >
                {t("loadError.retry")}
              </Button>
            </Stack>
          ) : empty ? (
            <EmptyState
              size="sm"
              icon={FiLink}
              title={t(
                usable.length ? "record.noneToLink" : "panel.empty.title",
              )}
              description={t("record.createHint")}
            />
          ) : !offered.length ? (
            <SearchEmptyState
              title={t("panel.noResults")}
              onClear={() => setSearch("")}
            />
          ) : (
            <Stack gap="2" role="group" aria-label={t("record.templates")}>
              {offered.map((template) => (
                <TemplateChoice
                  key={template.id}
                  template={template}
                  selected={picked.includes(template.id)}
                  full={isFull}
                  onToggle={() => toggle(template.id)}
                />
              ))}
            </Stack>
          )}
        </Stack>
      </Stack>
    </AppModal>
  );

  return (
    <Suspense fallback={selection}>
      {creating ? (
        <TemplateEditor
          template={null}
          onCancel={() => setCreating(false)}
          onSaved={(id) => {
            setSearch("");
            setChosen((current) => [...current, id]);
            setCreating(false);
          }}
        />
      ) : (
        selection
      )}
    </Suspense>
  );
}
