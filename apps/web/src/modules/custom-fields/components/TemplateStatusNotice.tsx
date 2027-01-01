import { Button } from "@chakra-ui/react";

import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { Notice } from "@/design-system/feedback/Notice";

import { useTemplateStatusNoticeController } from "@/modules/custom-fields/hooks/useTemplateStatusNoticeController";
import type { TemplateStatusNoticeProps } from "@/modules/custom-fields/hooks/useTemplateStatusNoticeController";

/** What the user must know of a saved template: it is archived, its changes
 *  are on the way to the records that have it, they stopped, or some records
 *  have an earlier version. */
export function TemplateStatusNotice(props: TemplateStatusNoticeProps) {
  const {
    onChange,
    t,
    showSuccess,
    archive,
    apply,
    isConfirming,
    setConfirming,
    id,
    isArchived,
    rollout,
    count,
    start,
  } = useTemplateStatusNoticeController(props);

  if (isArchived)
    return (
      <Notice
        action={
          <Button
            size="sm"
            variant="outline"
            loading={archive.isPending}
            onClick={() =>
              archive.mutate(
                { id, isArchived: false },
                {
                  onSuccess: (next) => {
                    showSuccess(t("archive.restored"));
                    onChange(next);
                  },
                },
              )
            }
          >
            {t("panel.restore")}
          </Button>
        }
      >
        {t("archive.notice")}
      </Notice>
    );
  if (rollout === "RUNNING")
    return (
      <Notice tone="info">
        {count > 0 ? t("rollout.running", { count }) : t("rollout.finishing")}
      </Notice>
    );
  if (count === 0) return null;
  const hasFailed = rollout === "FAILED";
  return (
    <>
      <Notice
        tone={hasFailed ? "error" : "info"}
        action={
          <Button
            size="sm"
            variant="outline"
            loading={apply.isPending}
            onClick={hasFailed ? start : () => setConfirming(true)}
          >
            {t(hasFailed ? "rollout.retry" : "rollout.apply")}
          </Button>
        }
      >
        {t(hasFailed ? "rollout.failed" : "rollout.outdated", { count })}
      </Notice>
      {isConfirming && (
        <ConfirmDialog
          isOpen
          onClose={() => setConfirming(false)}
          onConfirm={start}
          isLoading={apply.isPending}
          isDanger={false}
          title={t("rollout.confirmTitle")}
          description={t("rollout.confirm", { count })}
          confirmLabel={t("rollout.apply")}
        />
      )}
    </>
  );
}
