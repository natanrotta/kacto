import { Flex, Text } from "@chakra-ui/react";

import { MAX_STAGES_PER_PIPELINE } from "@pingo/shared-types";

import {
  isDraftValid,
  moveStage,
  removeStage,
  updateStage,
} from "@/modules/pipeline/utils/stagesDraft";
import { FiCheck, FiKanban, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { PageIconTile } from "@/design-system/layout/PageIconTile";
import { useStagesEditorModalController } from "@/modules/pipeline/hooks/useStagesEditorModalController";
import type { StagesEditorModalProps } from "@/modules/pipeline/hooks/useStagesEditorModalController";
import { FixedHead, InsertGap } from "./StageEditorParts";
import { StageShell, EditableStage, Preview } from "./EditableStage";

/** The stages of an origin as the board shows them: Base and Concluído fixed
 *  at the ends, every other one with its color, its name, ‹ › to move and a
 *  bin; the "+" between two adds one there. Nothing is saved before "Salvar". */
export function StagesEditorModal(props: StagesEditorModalProps) {
  const {
    isOpen,
    onClose,
    detail,
    t,
    draft,
    setDraft,
    pendingRemove,
    setPendingRemove,
    confirmDiscard,
    setConfirmDiscard,
    added,
    save,
    entry,
    exit,
    isFull,
    close,
    add,
    remove,
    submit,
  } = useStagesEditorModalController(props);

  const insert = (index: number) => (
    <InsertGap disabled={isFull} onAdd={() => add(index)} />
  );

  return (
    <>
      <AppModal
        isOpen={isOpen}
        onClose={close}
        title={t("stages.title")}
        description={t("stages.description", {
          group: detail.group.name,
          name: detail.pipeline.name,
        })}
        titleIcon={<PageIconTile icon={FiKanban} />}
        size="cover"
        maxW="min(1180px, 94vw)"
        height="min(560px, 84dvh)"
        isBodyFill
        primaryActionLabel={t("stages.save")}
        primaryActionIcon={<FiCheck aria-hidden />}
        submitOnEnter
        onPrimaryAction={submit}
        isPrimaryDisabled={!isDraftValid(draft)}
        isPrimaryLoading={save.isPending}
        cancelActionIcon={<FiX aria-hidden />}
        footerLeft={
          <Text
            fontSize="sm"
            color="text.muted"
            data-cy="pipeline-stages-summary"
          >
            {t("stages.summary", {
              count: draft.length + 2,
              custom: draft.length,
              max: MAX_STAGES_PER_PIPELINE,
            })}
            {isFull
              ? ` · ${t("stages.full", { max: MAX_STAGES_PER_PIPELINE })}`
              : ""}
          </Text>
        }
      >
        <Flex
          flex="1"
          minH={0}
          p="3"
          gap="0"
          overflowX="auto"
          align="stretch"
          borderRadius="2xl"
          bg="bg.subtle"
          borderWidth="1px"
          borderColor="border.subtle"
          data-cy="pipeline-stages-editor"
        >
          {entry ? (
            <StageShell
              color={entry.color}
              label={entry.name}
              data-cy="pipeline-stage-fixed"
            >
              <FixedHead
                name={entry.name}
                color={entry.color}
                badge={t("stages.entry")}
                icon="lock"
              />
              <Preview count={entry.dealCount} />
            </StageShell>
          ) : null}
          {insert(-1)}
          {draft.map((stage, index) => (
            <Flex key={stage.key} flexShrink={0} align="stretch">
              <EditableStage
                stage={stage}
                index={index}
                total={draft.length}
                isNew={stage.key === added}
                onChange={(patch) =>
                  setDraft((current) => updateStage(current, stage.key, patch))
                }
                onMove={(by) =>
                  setDraft((current) => moveStage(current, index, by))
                }
                onRemove={() => remove(stage)}
              />
              {insert(index)}
            </Flex>
          ))}
          {exit ? (
            <StageShell
              color={exit.color}
              label={exit.name}
              data-cy="pipeline-stage-fixed"
            >
              <FixedHead
                name={exit.name}
                color={exit.color}
                badge={t("stages.exit")}
                icon="flag"
              />
              <Preview count={exit.dealCount} />
            </StageShell>
          ) : null}
        </Flex>
      </AppModal>
      <ConfirmDialog
        isOpen={pendingRemove !== null}
        onClose={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove)
            setDraft((current) => removeStage(current, pendingRemove.key));
          setPendingRemove(null);
        }}
        title={t("stages.removeTitle", { name: pendingRemove?.name ?? "" })}
        description={t("stages.removeDescription", {
          count: pendingRemove?.dealCount ?? 0,
        })}
        confirmLabel={t("stages.removeConfirm")}
      />
      <ConfirmDialog
        isOpen={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
        title={t("stages.discardTitle")}
        description={t("stages.discardDescription")}
        confirmLabel={t("stages.discardConfirm")}
      />
    </>
  );
}
