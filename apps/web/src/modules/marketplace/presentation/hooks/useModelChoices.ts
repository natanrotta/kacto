import { useState } from "react";
import type { MarketplaceKind } from "@pingo/shared-types";
import {
  type AgentReachForm,
  INITIAL_REACH_FORM,
  reachErrorsOf,
  reachOf,
} from "@/modules/ai-actions";
import type {
  ApplyModelInput,
  MarketplaceFieldRoom,
  MarketplaceModelDetail,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { emailShapeOf } from "@/modules/marketplace/presentation/utils/emailShape";
import { newIdempotencyKey } from "@/shared/utils/idempotencyKey";

const OWN_TYPE = {
  kits: null,
  pipeline: "pipeline",
  customFields: "fieldTemplate",
  lostReasons: null,
  tags: null,
  emails: "email",
  agents: "agent",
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
  agentRoom: number | undefined;
}

/** What the user decides about a model before it is applied. */
export function useModelChoices({ model, parts, fieldRoom, agentRoom }: Plan) {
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
  const [reach, setReach] = useState(INITIAL_REACH_FORM);

  const own = ownPartOf(model, parts);
  const name = typedName ?? own?.label ?? "";
  const linkRoom =
    own?.type === "fieldTemplate" ? (fieldRoom?.[own.record] ?? 0) : 0;
  // The last place may be gone since it was asked for.
  const isAutoLinked = wantsAutoLink && linkRoom > 0;
  const isIn = ({ key, isBlocked }: MarketplacePart) =>
    !isBlocked && !skipped.has(key);
  const hasPipeline = parts.some(
    (part) => part.type === "pipeline" && part.isNew && isIn(part),
  );
  const newFields = parts.filter(
    (part) => part.type === "fieldTemplate" && part.isNew && isIn(part),
  ).length;
  const isOverRoom = fieldRoom !== undefined && newFields > fieldRoom.account;
  const newAgents = parts.filter(
    (part) => part.type === "agent" && part.isNew && isIn(part),
  ).length;
  const isOverAgentRoom = agentRoom !== undefined && newAgents > agentRoom;
  /** Only of an agent that hears of what is with nobody. */
  const reachErrors =
    own?.type === "agent" && own.isNew && own.hearsUnassigned
      ? reachErrorsOf(reach)
      : {};

  const toggle = (keys: string[], isChosen: boolean) =>
    setSkipped((current) => {
      const next = new Set(current);
      for (const key of keys)
        if (isChosen) next.delete(key);
        else next.add(key);
      return next;
    });
  const setReachField = <Field extends keyof AgentReachForm>(
    field: Field,
    value: AgentReachForm[Field],
  ) => setReach((current) => ({ ...current, [field]: value }));

  const input: ApplyModelInput = {
    requestId,
    skip: [...skipped],
    ...(own?.isNew &&
      own.type === "pipeline" && { names: { pipeline: name.trim() } }),
    ...(own?.isNew &&
      own.type === "fieldTemplate" && {
        names: { fieldTemplate: name.trim() },
        autoLink: isAutoLinked,
      }),
    ...(own?.isNew &&
      own.type === "email" && { names: { emailTemplate: name.trim() } }),
    ...(own?.isNew &&
      own.type === "agent" && {
        names: { agent: name.trim() },
        ...(own.hearsUnassigned && {
          reach: reachOf({ ...reach, unassigned: true }),
        }),
      }),
    ...(hasPipeline && groupId && { groupId }),
  };

  return {
    own,
    name,
    setName: deciding(setTypedName),
    groupId,
    hasPipeline,
    setGroupId: deciding(setGroupId),
    linkRoom,
    isAutoLinked,
    setAutoLinked: deciding(setAutoLinked),
    isIn,
    toggle: deciding(toggle),
    isOverRoom,
    isOverAgentRoom,
    reach,
    setReachField: deciding(setReachField) as typeof setReachField,
    reachErrors,
    canApply:
      parts.some(isIn) &&
      (!own?.isNew || name.trim() !== "") &&
      !isOverRoom &&
      !isOverAgentRoom,
    input,
  };
}

export type ModelChoices = ReturnType<typeof useModelChoices>;
