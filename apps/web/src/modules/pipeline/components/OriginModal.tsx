import { chakra, Stack } from "@chakra-ui/react";

import { MAX_PIPELINE_NAME_LENGTH } from "@kacto/shared-types";

import { FormField } from "@/design-system/forms/FormField";
import { SelectField } from "@/design-system/forms/SelectField";
import { FiCheck, FiPlus, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";

import { useOriginModalController } from "@/modules/pipeline/hooks/useOriginModalController";
import type { OriginModalProps } from "@/modules/pipeline/hooks/useOriginModalController";

const FORM_ID = "pipeline-origin-form";

/** An origin: a name and the group it is in. A new one starts with Base and
 *  Concluído. */
export function OriginModal(props: OriginModalProps) {
  const {
    isOpen,
    onClose,
    groups,
    origin,
    t,
    name,
    setName,
    groupId,
    setGroupId,
    error,
    setError,
    create,
    update,
    trimmed,
    groupName,
    handleSubmit,
  } = useOriginModalController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t(origin ? "originModal.editTitle" : "originModal.createTitle")}
      description={t(
        origin ? "originModal.editDescription" : "originModal.description",
      )}
      size="sm"
      primaryActionLabel={
        origin
          ? t("originModal.save")
          : groupName
            ? t("originModal.createIn", { group: groupName })
            : t("originModal.create")
      }
      primaryActionIcon={
        origin ? <FiCheck aria-hidden /> : <FiPlus aria-hidden />
      }
      primaryActionFormId={FORM_ID}
      isPrimaryDisabled={!trimmed}
      isPrimaryLoading={create.isPending || update.isPending}
      cancelActionIcon={<FiX aria-hidden />}
    >
      <chakra.form
        id={FORM_ID}
        onSubmit={handleSubmit}
        noValidate
        data-cy="pipeline-origin-form"
      >
        <Stack gap="4">
          <FormField
            label={t("originModal.name")}
            placeholder={t("originModal.namePlaceholder")}
            value={name}
            onChange={(value) => {
              setName(value);
              setError(null);
            }}
            error={error ?? undefined}
            maxLength={MAX_PIPELINE_NAME_LENGTH}
            autoComplete="off"
            autoFocus
          />
          {groups.length > 0 ? (
            <SelectField
              label={t("originModal.group")}
              value={groupId}
              onChange={setGroupId}
              options={groups.map((group) => ({
                value: group.id,
                label: `${group.emoji} ${group.name}`,
              }))}
              data-cy="pipeline-origin-group"
            />
          ) : null}
        </Stack>
      </chakra.form>
    </AppModal>
  );
}
