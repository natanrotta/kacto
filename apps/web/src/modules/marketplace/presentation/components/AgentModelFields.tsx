import type { RefObject } from "react";
import { accountEventKind, MAX_AGENT_NAME_LENGTH } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { AgentReachFields } from "@/modules/ai-actions";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import type { ModelChoices } from "@/modules/marketplace/presentation/hooks/useModelChoices";
import { FormField } from "@/shared/components/forms/FormField";

interface AgentModelFieldsProps {
  part: Extract<MarketplacePart, { type: "agent" }>;
  nameRef: RefObject<HTMLInputElement | null>;
  name: string;
  nameError?: string;
  onNameChange: (name: string) => void;
  choices: Pick<ModelChoices, "reach" | "setReachField" | "reachErrors">;
  /** The user tried to apply it with something missing. */
  showsErrors: boolean;
}

/** What the user decides about a ready-made agent: its name and, when it
 *  hears of what is with nobody, of where. */
export function AgentModelFields({
  part: { hears, hearsUnassigned },
  nameRef,
  name,
  nameError,
  onNameChange,
  choices,
  showsErrors,
}: AgentModelFieldsProps) {
  const { t } = useTranslation("marketplace");
  const kinds = new Set(hears.map(accountEventKind));
  return (
    <>
      <FormField
        ref={nameRef}
        label={t("agents.name")}
        value={name}
        error={nameError}
        onChange={onNameChange}
        maxLength={MAX_AGENT_NAME_LENGTH}
        autoComplete="off"
      />
      {hearsUnassigned ? (
        <AgentReachFields
          formData={choices.reach}
          errors={showsErrors ? choices.reachErrors : {}}
          setField={choices.setReachField}
          hidesPipelines={!kinds.has("deal")}
          hidesDevices={!kinds.has("chat")}
        />
      ) : null}
    </>
  );
}
