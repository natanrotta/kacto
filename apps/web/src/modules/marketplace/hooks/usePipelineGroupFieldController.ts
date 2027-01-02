import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorCodes } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import {
  DEFAULT_GROUP_COLOR,
  DEFAULT_GROUP_EMOJI,
  useCreatePipelineGroupMutation,
  usePipelineGroupsQuery,
} from "@/modules/pipeline";
import { useLoadingPhase } from "@/design-system/motion";
import { useNotify } from "@/shared/hooks/useNotify";
import { normalize } from "@/modules/marketplace/utils/filterModels";

export function usePipelineGroupFieldController(
  enabled: boolean,
  value: string | undefined,
  onChange: (groupId: string) => void,
) {
  const { t } = useTranslation("marketplace");
  const { showError } = useNotify();
  const [search, setSearch] = useState("");
  const query = usePipelineGroupsQuery(enabled);
  const phase = useLoadingPhase(enabled && query.isPending);
  const create = useCreatePipelineGroupMutation();
  const groups = query.data ?? [];
  const defaultGroup = groups.find((group) => group.isDefault);
  const chosen = value || defaultGroup?.id || "";
  const options = groups.map(({ id, emoji, name }) => ({
    id,
    name,
    label: `${emoji} ${name}`,
  }));
  // Applying the model creates the default group if the account has none.
  if (!defaultGroup) {
    const label = t("pipeline.defaultGroup");
    options.unshift({ id: "", name: label, label });
  }
  const label = options.find(({ id }) => id === chosen)?.label;
  const term = normalize(search);
  const items = options.filter((item) => normalize(item.name).includes(term));
  const hasLabel = (name: string) =>
    options.some((item) => normalize(item.name) === normalize(name));

  const onCreate = async (name: string) => {
    try {
      const group = await create.mutateAsync({
        name,
        color: DEFAULT_GROUP_COLOR,
        emoji: DEFAULT_GROUP_EMOJI,
      });
      onChange(group.id);
    } catch (error) {
      if (
        error instanceof AppError &&
        error.code === ErrorCodes.PIPELINE_GROUP_NAME_TAKEN
      )
        showError(new Error(t("pipeline:errors.groupNameTaken")));
      else showError(error);
      return false;
    }
  };

  return {
    t,
    query,
    phase,
    ready: phase === "ready" && query.isSuccess && !!label,
    chosen,
    label,
    items,
    search,
    setSearch,
    onChange,
    onCreate,
    hasLabel,
    isCreating: create.isPending,
  };
}

export type PipelineGroupFieldProps = ReturnType<
  typeof usePipelineGroupFieldController
>;
