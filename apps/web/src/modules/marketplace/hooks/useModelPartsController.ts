import { type RefObject, useEffect, useRef } from "react";

import { useTranslation } from "react-i18next";
import type {
  MarketplaceFieldRoom,
  MarketplaceModelDetail,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import type { ModelChoices } from "@/modules/marketplace/hooks/useModelChoices";

import { useEnterOnMount, useEnterOnChange } from "@/design-system/motion";

export interface ModelPartsProps {
  model: MarketplaceModelDetail["model"] | undefined;
  /** What applying it would do or, once applied, what it did. */
  parts: MarketplacePart[];
  own: MarketplacePart | undefined;
  fieldRoom: MarketplaceFieldRoom | undefined;
  agentRoom: number | undefined;
  isApplied: boolean;
  isPending: boolean;
  choices: ModelChoices;
  nameRef: RefObject<HTMLInputElement | null>;
  hasTakenName: boolean;
  onNameChange: (name: string) => void;
  /** The user tried to apply it with something missing. */
  showsErrors: boolean;
}
export function useModelPartsController({
  model,
  parts,
  own,
  fieldRoom,
  agentRoom,
  isApplied,
  isPending,
  choices,
  nameRef,
  hasTakenName,
  onNameChange,
  showsErrors,
}: ModelPartsProps) {
  const { t } = useTranslation("marketplace");
  const topRef = useRef<HTMLParagraphElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useEnterOnMount(content, { y: 8, durationMs: 240 });
  useEnterOnChange(content, isApplied);
  // The previous step may have been scrolled to the end of a long list.
  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "start" });
  }, [isApplied]);
  const inside = parts.filter((part) => part !== own);
  const sensitive = inside.filter(
    (part) =>
      part.type === "fieldTemplate" &&
      part.isSensitive &&
      part.isNew &&
      (isApplied || choices.isIn(part)),
  );
  const agents = parts
    .filter((part) => part.type === "agent")
    .filter((part) => part.isNew);
  const hasGroup =
    !isApplied && own?.type !== "pipeline" && choices.hasPipeline;
  const nameField = { nameRef, name: choices.name, onNameChange };
  return {
    model,
    parts,
    own,
    fieldRoom,
    agentRoom,
    isApplied,
    isPending,
    choices,
    nameRef,
    hasTakenName,
    onNameChange,
    showsErrors,
    t,
    topRef,
    content,
    inside,
    sensitive,
    agents,
    hasGroup,
    nameField,
  };
}
