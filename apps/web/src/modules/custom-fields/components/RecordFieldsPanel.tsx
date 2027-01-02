import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { useEffect, useState } from "react";
import { Button, Skeleton, Stack } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { LinkTemplateButton } from "@/modules/custom-fields/components/LinkTemplateButton";
import { TemplateFields } from "@/modules/custom-fields/components/TemplateFields";
import type { RecordFieldsFormState } from "@/modules/custom-fields/hooks/useRecordFieldsForm";
import { FiLayoutTemplate } from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { normalize } from "@/modules/custom-fields/utils/templateSearch";
import { Notice } from "@/design-system/feedback/Notice";

interface RecordFieldsPanelProps {
  form: RecordFieldsFormState;
  singleColumn?: boolean;
  searchable?: boolean;
}

/** The "Campos personalizados" tab of a contact or a deal that exists: the
 *  templates linked to it, to fill, link and take out. */
export function RecordFieldsPanel({
  form,
  singleColumn,
  searchable = false,
}: RecordFieldsPanelProps) {
  const { t } = useTranslation(["customFields", "common"]);
  const [search, setSearch] = useState("");
  const [upgrading, setUpgrading] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [hiding, setHiding] = useState<{
    templateId: string;
    id: string;
    label: string;
  } | null>(null);
  const { templates } = form;
  // Reveal validation errors and keep the field mounted through the last keystroke.
  const invalid =
    searchable &&
    templates.some(({ fields }) => fields.some((field) => form.errorOf(field)));
  useEffect(() => {
    if (invalid) setSearch("");
  }, [invalid]);
  const phase = useLoadingPhase(form.isLoading);

  if (form.isError)
    return (
      <RetryNotice
        title={t("loadError.title")}
        description={t("loadError.description")}
        retryLabel={t("loadError.retry")}
        onRetry={form.refetch}
      />
    );
  if (phase !== "ready")
    return (
      <DelayedSkeleton phase={phase}>
        <Stack gap="4" aria-hidden data-cy="custom-fields-skeleton">
          <Skeleton h="8" />
          <Skeleton h="40" borderRadius="xl" />
        </Stack>
      </DelayedSkeleton>
    );

  const term = normalize(search);
  const matches = !term
    ? templates
    : templates.filter(
        ({ name, fields }) =>
          normalize(name).includes(term) ||
          fields.some(
            (field) =>
              form.errorOf(field) || normalize(field.label).includes(term),
          ),
      );
  const linkAction = (
    <LinkTemplateButton
      kind={form.kind}
      linkedIds={templates.map(({ id }) => id)}
      onLink={form.link}
      isLoading={form.isLinking}
    />
  );
  return (
    <Stack gap="4" data-cy="custom-fields-panel">
      {form.isMissing ? <Notice>{t("record.missing")}</Notice> : null}
      {searchable && templates.length > 0 ? (
        <FilterBar
          size="sm"
          searchPlaceholder={t("filter.search")}
          searchValue={search}
          onSearchChange={setSearch}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
        />
      ) : null}
      <TemplateFields
        templates={matches}
        singleColumn={singleColumn}
        valueOf={form.valueOf}
        errorOf={form.errorOf}
        onChange={form.change}
        onUnlink={form.unlink}
        onRemoveField={({ id, label }, template) =>
          setHiding({
            templateId: template.id,
            id,
            label,
          })
        }
        noticeOf={(template) =>
          template.isOutdated ? (
            <Notice
              tone="info"
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  // A field that leaves would take what was typed in it.
                  disabled={form.hasChanges || form.isLinking}
                  onClick={() => setUpgrading(template)}
                >
                  {t("record.upgrade")}
                </Button>
              }
            >
              {t(
                form.hasChanges ? "record.outdatedUnsaved" : "record.outdated",
              )}
            </Notice>
          ) : null
        }
        isDisabled={form.isLinking}
        linkAction={linkAction}
        emptyState={
          templates.length > 0 ? (
            <EmptyState
              size="sm"
              icon={FiLayoutTemplate}
              title={t("filter.noFields")}
              description={t("common:filter.noResultsHint")}
            />
          ) : (
            <EmptyState
              size="sm"
              icon={FiLayoutTemplate}
              title={t("record.empty.title")}
              description={t("record.empty.description")}
            />
          )
        }
      />
      <ConfirmDialog
        isOpen={upgrading !== null}
        onClose={() => setUpgrading(null)}
        onConfirm={() => {
          if (upgrading) form.upgrade(upgrading.id, () => setUpgrading(null));
        }}
        isLoading={form.isLinking}
        isDanger={false}
        title={t("record.confirmUpgrade.title", {
          name: upgrading?.name ?? "",
        })}
        description={t("record.confirmUpgrade.description")}
        confirmLabel={t("record.confirmUpgrade.confirm")}
      />
      <ConfirmDialog
        isOpen={hiding !== null}
        onClose={() => setHiding(null)}
        onConfirm={() => {
          if (hiding)
            form.hideField(hiding.templateId, hiding.id, () => setHiding(null));
        }}
        isLoading={form.isLinking}
        title={t("record.confirmHide.title", { name: hiding?.label ?? "" })}
        description={t("record.confirmHide.description")}
        confirmLabel={t("record.confirmHide.confirm")}
      />
    </Stack>
  );
}
