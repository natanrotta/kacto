import { useState } from "react";
import type { MarketplaceKind } from "@pingo/shared-types";
import type {
  ApplyModelInput,
  MarketplaceFieldRoom,
  MarketplaceModelDetail,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { emailShapeOf } from "@/modules/marketplace/presentation/utils/emailShape";
import { newIdempotencyKey } from "@/shared/utils/idempotencyKey";

const OWN_TYPE = {
  pipeline: "pipeline",
  customFields: "fieldTemplate",
  lostReasons: null,
  tags: null,
  emails: "email",
} as const satisfies Record<MarketplaceKind, MarketplacePart["type"] | null>;

type Model = MarketplaceModelDetail["model"] | undefined;

/** The piece the model itself is, which has a name to choose. A series of
 *  e-mails is none of them. */
export const ownPartOf = (model: Model, parts: MarketplacePart[]) =>
  model && emailShapeOf(model) !== "series"
    ? parts.find(({ type }) => type === OWN_TYPE[model.kind])
    : undefined;

interface Plan {
  model: Model;
  parts: MarketplacePart[];
  fieldRoom: MarketplaceFieldRoom | undefined;
}

/** What the user decides about a model before it is applied. */
export function useModelChoices({ model, parts, fieldRoom }: Plan) {
  // A retry after a failure is the same intent: it never applies twice.
  const [requestId, setRequestId] = useState(newIdempotencyKey);
  // Another choice is another one: with the same id, an application whose
  // answer was lost would answer for it.
  const deciding =
    <Args extends unknown[]>(decide: (...args: Args) => void) =>
    (...args: Args) => {
      setRequestId(newIdempotencyKey());
      decide(...args);
    };
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  /** None until the user types: the name the preview suggests. */
  const [typedName, setTypedName] = useState<string>();
  const [groupId, setGroupId] = useState<string>();
  const [wantsAutoLink, setAutoLinked] = useState(false);

  const own = ownPartOf(model, parts);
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
    ...(own?.type === "email" && { names: { emailTemplate: name.trim() } }),
    ...(groupId && { groupId }),
  };

  return {
    own,
    name,
    setName: deciding(setTypedName),
    groupId,
    setGroupId: deciding(setGroupId),
    linkRoom,
    isAutoLinked,
    setAutoLinked: deciding(setAutoLinked),
    isIn,
    toggle: deciding(toggle),
    isOverRoom,
    canApply: parts.some(isIn) && (!own || name.trim() !== "") && !isOverRoom,
    input,
  };
}

export type ModelChoices = ReturnType<typeof useModelChoices>;
