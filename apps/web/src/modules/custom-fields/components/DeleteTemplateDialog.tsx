import { Skeleton, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import type {
  CustomFieldTemplate,
  CustomFieldTemplateDetail,
} from "@/modules/custom-fields/domain/entities/CustomField";
import { useUsageText } from "@/modules/custom-fields/hooks/useUsageText";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { Notice } from "@/design-system/feedback/Notice";

import { useDeleteTemplateDialogController } from "@/modules/custom-fields/hooks/useDeleteTemplateDialogController";

/** A template, archived or not, and everything answered with it: who loses
 *  what is said first, and its name is written to confirm. */
export function DeleteTemplateDialog(props: {
  template: CustomFieldTemplate | null;
  onClose: () => void;
}) {
  const {
    template,
    onClose,
    t,
    showSuccess,
    data,
    isError,
    isFetching,
    refetch,
    remove,
    name,
    detail,
    shared,
  } = useDeleteTemplateDialogController(props);

  // Nobody deletes without knowing who loses the data.
  if (isError && !data)
    return (
      <ConfirmDialog
        {...shared}
        onConfirm={() => void refetch()}
        isLoading={isFetching}
        isDanger={false}
        description={t("loadError.description")}
        confirmLabel={t("loadError.retry")}
      />
    );
  return (
    <ConfirmDialog
      {...shared}
      onConfirm={() => {
        if (!template) return;
        remove.mutate(template.id, {
          onSuccess: () => showSuccess(t("delete.done")),
          onSettled: onClose,
        });
      }}
      isLoading={remove.isPending || !detail}
      description={
        detail ? (
          <DeletionLoss template={detail} />
        ) : (
          <Skeleton h="20" aria-hidden />
        )
      }
      typeToConfirm={name}
      confirmLabel={t("panel.delete")}
    />
  );
}

function DeletionLoss({ template }: { template: CustomFieldTemplateDetail }) {
  const { t } = useTranslation("customFields");
  const usage = useUsageText()(template);
  const { contactCount, dealCount, unlinkedCount, isArchived } = template;
  const count = contactCount + dealCount;
  if (count + unlinkedCount === 0) return <Text>{t("delete.unused")}</Text>;
  return (
    <Stack gap="3">
      <Notice
        tone="error"
        title={count > 0 ? t("delete.loss", { count, usage }) : undefined}
      >
        {count > 0 ? `${t("delete.lossHint")} ` : null}
        {unlinkedCount > 0
          ? `${t("delete.unlinked", { count: unlinkedCount })} `
          : null}
        {t("delete.noWayBack")}
      </Notice>
      {isArchived ? null : <Text>{t("delete.archiveInstead")}</Text>}
    </Stack>
  );
}
