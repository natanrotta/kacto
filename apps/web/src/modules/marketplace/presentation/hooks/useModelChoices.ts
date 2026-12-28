import { useState } from "react";
import type { MarketplaceKind } from "@pingo/shared-types";
import type {
  ApplyModelInput,
  MarketplaceFieldRoom,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { newIdempotencyKey } from "@/shared/utils/idempotencyKey";

const OWN_TYPE = {
  pipeline: "pipeline",
  customFields: "fieldTemplate",
  lostReasons: null,
  tags: null,
} as const satisfies Record<MarketplaceKind, MarketplacePart["type"] | null>;

/** The piece the model itself is, which has a name to choose. */
export const ownPartOf = (
  kind: MarketplaceKind | undefined,
  parts: MarketplacePart[],
) => kind && parts.find(({ type }) => type === OWN_TYPE[kind]);

interface Plan {
  kind: MarketplaceKind | undefined;
  parts: MarketplacePart[];
  fieldRoom: MarketplaceFieldRoom | undefined;
}

/** What the user decides about a model before it is applied. */
export function useModelChoices({ kind, parts, fieldRoom }: Plan) {
  // A retry after a failure is the same intent: it never applies twice.
  const [requestId] = useState(newIdempotencyKey);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  /** None until the user types: the name the preview suggests. */
  const [typedName, setTypedName] = useState<string>();
  const [groupId, setGroupId] = useState<string>();
  const [wantsAutoLink, setAutoLinked] = useState(false);

  const own = ownPartOf(kind, parts);
  const name = typedName ?? own?.label ?? "";
  const linkRoom =
    own?.type === "fieldTemplate" ? (fieldRoom?.[own.record] ?? 0) : 0;
  // The last place may be gone since it was asked for.
  const isAutoLinked = wantsAutoLink && linkRoom > 0;
  const isIn = ({ key, isBlocked }: MarketplacePart) =>
    !isBlocked && !skipped.has(key);
  const newFields = parts.filter(
    (part) => part.type === "fieldTemplate" && part.isNew && isIn(part),
  ).length;
  const isOverRoom = fieldRoom !== undefined && newFields > fieldRoom.account;

  const toggle = (key: string, isChosen: boolean) =>
    setSkipped((current) => {
      const next = new Set(current);
      if (isChosen) next.delete(key);
      else next.add(key);
      return next;
    });

  const input: ApplyModelInput = {
    requestId,
    skip: [...skipped],
    ...(own?.type === "pipeline" && { names: { pipeline: name.trim() } }),
    ...(own?.type === "fieldTemplate" && {
      names: { fieldTemplate: name.trim() },
      autoLink: isAutoLinked,
    }),
    ...(groupId && { groupId }),
  };

  return {
    own,
    name,
    setName: setTypedName,
    groupId,
    setGroupId,
    linkRoom,
    isAutoLinked,
    setAutoLinked,
    isIn,
    toggle,
    isOverRoom,
    canApply: parts.some(isIn) && (!own || name.trim() !== "") && !isOverRoom,
    input,
  };
}

export type ModelChoices = ReturnType<typeof useModelChoices>;
