import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { TRASH_RENAME_LIMIT } from "@kacto/shared-types";
import { Skeleton, Stack, Text } from "@chakra-ui/react";
import { CheckboxField } from "@/design-system/forms/CheckboxField";
import { FormField } from "@/design-system/forms/FormField";
import { AppModal } from "@/design-system/overlays/AppModal";
import { Notice } from "@/design-system/feedback/Notice";
import { trashKey } from "../domain/trash";
import type { TrashView } from "../hooks/useTrashController";

export function RestoreTrashModal({
  view,
  finalFocusEl,
}: {
  view: TrashView;
  finalFocusEl: () => HTMLElement | null;
}) {
  const {
    t,
    targets,
    single,
    choose,
    preview,
    checked,
    toggle,
    confirm,
    canConfirm,
    restore,
    completed,
    name,
    rename,
  } = view;
  const count = targets.length;
  const phase = useLoadingPhase(!!single && preview.isPending);
  return (
    <AppModal
      isOpen
      size="sm"
      scrollBehavior="inside"
      isLocked={restore.isPending}
      onClose={() => choose(null)}
      finalFocusEl={finalFocusEl}
      title={
        single
          ? t("trash.confirm", { name: single.label })
          : t("trash.confirmMany", { count })
      }
      description={
        !single
          ? t("trash.previewMany")
          : preview.data?.length
            ? t("trash.preview")
            : t("trash.previewOne")
      }
      primaryActionLabel={t("trash.restore")}
      onPrimaryAction={confirm}
      isPrimaryLoading={restore.isPending}
      isPrimaryDisabled={
        phase !== "ready" || !canConfirm || restore.isError || restore.isPending
      }
    >
      <Stack gap={3}>
        {single?.conflict === "duplicate" && (
          <FormField
            value={name}
            required
            disabled={restore.isPending}
            maxLength={TRASH_RENAME_LIMIT[single.entity]}
            label={t("trash.rename")}
            onChange={rename}
          />
        )}
        {restore.isError || (single && preview.isError) ? (
          <Notice tone="error">{t("trash.refresh")}</Notice>
        ) : !single ? (
          restore.isPending ? (
            <Text role="status">
              {t("trash.progress", { completed, count })}
            </Text>
          ) : (
            <Stack as="ul" ps="4" gap="1">
              {targets.map((item) => (
                <Text
                  as="li"
                  fontSize="sm"
                  key={trashKey(item)}
                  overflowWrap="anywhere"
                >
                  {item.label}
                </Text>
              ))}
            </Stack>
          )
        ) : phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Skeleton h={10} />
          </DelayedSkeleton>
        ) : (
          preview.data?.map((item) => (
            <CheckboxField
              key={trashKey(item)}
              checked={checked(item)}
              disabled={!!item.conflict || restore.isPending}
              onChange={() => toggle(item)}
              label={
                <Text as="span" overflowWrap="anywhere">
                  {t("trash." + item.entity)} · {item.label}
                </Text>
              }
              description={
                item.conflict ? t("trash." + item.conflict) : undefined
              }
            />
          ))
        )}
      </Stack>
    </AppModal>
  );
}
