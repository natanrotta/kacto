import { ScheduleEvent } from "@/entities/calendar/ScheduleEvent";
import {
  Button,
  Icon,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";

import { AppError } from "@/core/errors/AppError";

import { DealEditor } from "@/modules/pipeline/components/DealEditor";

import { FiTrash2, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { useDealModalController } from "@/modules/pipeline/hooks/useDealModalController";
import type { DealModalProps } from "@/modules/pipeline/hooks/useDealModalController";

const FORM_ID = "deal-form";

/**
 * A deal and its contact, as the contact modal is a contact, in tabs:
 * the deal (status and stage, value and assignee two by two, then the tags),
 * its custom fields, the contact's own form, and what happened to the
 * deal. One save keeps every form; the assignee is saved as it is chosen;
 * a deal won or lost is confirmed (and a reason asked) over the modal.
 */
export function DealModal(props: DealModalProps) {
  const {
    dealId,
    pipelineId,
    stages,
    tags,
    areTagsLoaded,
    agents,
    now,
    onCloseDeal,
    onReopen,
    onRemove,
    onMoveStage,
    t,
    query,
    deal,
    contactQuery,
    contact,
    tab,
    setTab,
    state,
    setState,
    close,
  } = useDealModalController(props);

  const renderBody = () => {
    const error = query.error ?? contactQuery.error;
    if (error) {
      const isGone = error instanceof AppError && error.statusCode === 404;
      return (
        <Stack gap="2" align="flex-start" p="6">
          <Text fontSize="sm" color="text.muted">
            {t(isGone ? "deals.modal.notFound" : "deals.modal.loadError")}
          </Text>
          {isGone ? null : (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                void query.refetch();
                if (contactQuery.isError) void contactQuery.refetch();
              }}
            >
              {t("error.retry")}
            </Button>
          )}
        </Stack>
      );
    }
    if (!deal || !contact) {
      return (
        <Stack gap="4" p="6" aria-hidden>
          <Skeleton h="8" w="48" />
          <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
            <Skeleton h="16" />
            <Skeleton h="16" />
            <Skeleton h="16" />
            <Skeleton h="16" />
          </SimpleGrid>
          <Skeleton h="32" />
        </Stack>
      );
    }
    return (
      <DealEditor
        key={deal.id}
        formId={FORM_ID}
        deal={deal}
        contact={contact}
        pipelineId={pipelineId}
        stages={stages}
        tags={tags}
        areTagsLoaded={areTagsLoaded}
        agents={agents}
        now={now}
        tab={tab}
        onTabChange={setTab}
        onStateChange={setState}
        onDone={close}
        onCloseDeal={onCloseDeal}
        onReopen={onReopen}
        onMoveStage={onMoveStage}
      />
    );
  };

  return (
    <AppModal
      headerActions={
        deal && contact ? (
          <ScheduleEvent
            contactId={contact.id}
            dealId={deal.id}
            assignee={deal.assignee}
          />
        ) : undefined
      }
      isOpen={dealId !== null}
      onClose={close}
      title={t("deals.modal.title")}
      description={
        deal
          ? t("deals.modal.description", { name: deal.contact.name })
          : undefined
      }
      size="lg"
      maxW="min(48rem, calc(100vw - 24px))"
      // Only the forms with a tag picker need to let its menu escape.
      allowOverflow={tab === "deal" || tab === "contact"}
      isBodyFill
      isBodyFlush
      isTabbed
      primaryActionLabel={t("deals.modal.save")}
      primaryActionFormId={FORM_ID}
      isPrimaryLoading={state.isSaving}
      isPrimaryDisabled={!deal || !contact || !state.hasChanges}
      cancelActionIcon={<FiX aria-hidden />}
      footerLeft={
        deal ? (
          <Button
            variant={"dangerOutline" as "outline"}
            onClick={() => onRemove(deal)}
            data-cy="pipeline-deal-remove"
          >
            <Icon boxSize={3.5} aria-hidden>
              <FiTrash2 />
            </Icon>
            {t("deals.modal.remove")}
          </Button>
        ) : undefined
      }
    >
      {renderBody()}
    </AppModal>
  );
}
