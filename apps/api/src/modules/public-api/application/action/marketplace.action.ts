import { randomUUID } from "node:crypto";

import {
  type ApplyMarketplaceModelRequestDTO,
  MARKETPLACE_PART_KINDS,
  MAX_CUSTOM_TEMPLATES_PER_ACCOUNT,
  type MarketplaceKind,
  type MarketplacePartDTO,
  renderEmailSubject,
} from "@kacto/shared-types";
import { customTemplateLimit } from "@modules/custom-fields/domain/value-object/custom-field-errors";
import { ApplyMarketplaceModelDTOSchema } from "@modules/marketplace/application/dto/marketplace.dto";
import { usableModel } from "@modules/marketplace/application/service/usable-model";
import {
  ApplyMarketplaceModelUseCase,
  GetMarketplaceModelUseCase,
} from "@modules/marketplace/application/use-case/models";
import { MarketplaceModelsApplyArgsSchema } from "@modules/public-api/application/dto/mcp-marketplace-tool.dto";
import type { Translate } from "@modules/public-api/application/service/account-language.service";
import { excerptOf } from "@modules/public-api/application/service/email-excerpt";
import { connectionSeat } from "@modules/public-api/application/service/marketplace-seat";
import { ADDS } from "@modules/public-api/application/service/tool-hints";
import { BadRequestError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { bodyOf, type FieldPair, fields, text } from "./action-body";
import { type AgentAction, defineAction } from "./agent-action";

type Names = NonNullable<ApplyMarketplaceModelRequestDTO["names"]>;

/** The kinds that are one thing with a name, and where the request has it. */
const NAMED: Partial<Record<MarketplaceKind, keyof Names>> = {
  pipeline: "pipeline",
  customFields: "fieldTemplate",
  emails: "emailTemplate",
};

const NOBODY = { name: null, email: null, phone: null };

const nameRefused = () =>
  new BadRequestError(
    "name: only for what is created, in a model of one pipeline, one set of custom fields or one e-mail",
    undefined,
    ErrorCodes.BAD_REQUEST,
  );

/** The name asked for, by the rule of what it names. */
function namesOf(
  { kind, emails }: { kind: MarketplaceKind; emails?: unknown[] },
  name: string | undefined,
): Names | undefined {
  if (name === undefined) return undefined;
  const slot = NAMED[kind];
  if (!slot || (emails && emails.length > 1)) throw nameRefused();
  return ApplyMarketplaceModelDTOSchema.shape.names.parse({ [slot]: name });
}

/** A piece on a line of its own, with what is inside it. */
const described = (part: MarketplacePartDTO): string => {
  const { label } = part;
  if (part.type === "pipeline")
    return `${label}: ${part.stages.map(({ name }) => name).join(" → ")}`;
  if (part.type === "fieldTemplate")
    return `${label}: ${part.fields.map((field) => field.label).join(", ")}`;
  // As a contact without a name reads it, not with the variables.
  if (part.type === "email")
    return `${label}: ${renderEmailSubject(part.subject, NOBODY)}`;
  return label;
};

const labels = (parts: MarketplacePartDTO[]): string =>
  parts.map(({ label }) => label).join(", ");

/** What is created, by type: a line for each thing that has something inside,
 *  one for all the tags and one for all the reasons. */
function created(t: Translate, parts: MarketplacePartDTO[]): FieldPair[] {
  const of = (type: MarketplacePartDTO["type"]) =>
    parts.filter((part) => part.type === type);
  const each = (type: "pipeline" | "email"): FieldPair[] =>
    of(type).map((part) => [t(`marketplace.part.${type}`), described(part)]);
  const templates = parts.filter((part) => part.type === "fieldTemplate");
  return [
    ...each("pipeline"),
    ...templates.map((part): FieldPair => [
      t(`marketplace.part.${part.record}Fields`),
      described(part),
    ]),
    // Who approves answers for keeping them, as the screen says.
    [
      t("marketplace.sensitive"),
      labels(templates.filter(({ isSensitive }) => isSensitive)),
    ],
    [t("marketplace.part.lostReason"), labels(of("lostReason"))],
    [t("marketplace.part.tag"), labels(of("tag"))],
    ...each("email"),
  ];
}
export function createMarketplaceActions(deps: {
  getMarketplaceModel: () => GetMarketplaceModelUseCase;
  applyMarketplaceModel: () => ApplyMarketplaceModelUseCase;
}) {
  const MARKETPLACE_ACTIONS: AgentAction[] = [
    defineAction({
      name: "marketplace_models_apply",
      hints: ADDS,
      title: "Apply a marketplace model",
      description:
        "Creates in the account what a model of the marketplace has inside. It always waits for a person's approval, who sees every piece: see it first with marketplace_models_get. What the account already has is reused. The agents of a kit are never created here.",
      properties: {
        key: { type: "string", description: "From marketplace_models_list." },
        name: {
          type: "string",
          description:
            "Only for a model of one pipeline, one set of custom fields or one e-mail. Without it, the name marketplace_models_get shows.",
        },
        skip: {
          type: "array",
          items: { type: "string" },
          description:
            "The keys of the pieces to leave out, from marketplace_models_get.",
        },
      },
      required: ["key"],
      args: MarketplaceModelsApplyArgsSchema,
      plan: async (
        { key, name, skip = [] },
        { accountId, modules, isApproved, t },
      ) => {
        const { model, parts, fieldRoom } = await deps
          .getMarketplaceModel()
          .execute(accountId, connectionSeat(modules), key);
        namesOf(model, name);
        const unknown = skip.find(
          (left) => !parts.some((part) => part.key === left),
        );
        if (unknown !== undefined) {
          throw new BadRequestError(
            `skip: this model has no piece "${unknown}"`,
            undefined,
            ErrorCodes.BAD_REQUEST,
          );
        }
        const isLeft = (part: MarketplacePartDTO) =>
          !!part.isBlocked || skip.includes(part.key);
        const left = parts.filter(isLeft);
        const kept = parts.filter((part) => !isLeft(part));
        // The name is of what the model is, not of what comes with it.
        const isNamed = (part: MarketplacePartDTO) =>
          MARKETPLACE_PART_KINDS[part.type] === model.kind;
        if (name && left.some(isNamed)) throw nameRefused();
        const added = kept
          .filter(({ isNew }) => isNew)
          .map((part) =>
            name && isNamed(part) ? { ...part, label: name } : part,
          );
        // Only to ask: once approved, the use case refuses what it cannot do,
        // and tells a request it already applied by its id.
        if (!isApproved && added.length === 0) {
          throw new BadRequestError(
            "Nothing to create: the account already has every piece, or it was left out",
            undefined,
            ErrorCodes.MARKETPLACE_NOTHING_TO_APPLY,
          );
        }
        const reused = kept.filter(({ isNew }) => !isNew);
        const isArchived = (part: MarketplacePartDTO) =>
          part.type === "fieldTemplate" && !!part.isArchived;
        const templates = added.filter(({ type }) => type === "fieldTemplate");
        if (!isApproved && fieldRoom && templates.length > fieldRoom.account) {
          throw customTemplateLimit(MAX_CUSTOM_TEMPLATES_PER_ACCOUNT);
        }
        const [first] = added;
        return {
          kind: "apply_model",
          title: t("marketplace.title"),
          summary: `${t(`marketplace.kinds.${model.kind}`)} · ${model.name}`,
          body: bodyOf(
            fields(
              ...created(t, added),
              [
                t("marketplace.reused"),
                labels(reused.filter((part) => !isArchived(part))),
              ],
              // Applying does not bring it back.
              [t("marketplace.archived"), labels(reused.filter(isArchived))],
              [t("marketplace.left"), labels(left)],
            ),
            text(
              added.length === 1 && first?.type === "email" && first.body
                ? excerptOf(first.body)
                : null,
            ),
          ),
          // What this connection cannot create stays out whoever approves it:
          // the person said yes to what they were shown.
          frozenArgs: { key, name, skip: left.map((part) => part.key) },
        };
      },
      execute: async ({ key, name, skip }, { accountId, modules, origin }) => {
        const seat = connectionSeat(modules);
        const { id, parts } = await deps.applyMarketplaceModel().execute({
          accountId,
          userId: null,
          seat,
          key,
          skip,
          names: namesOf(usableModel(key, seat), name),
          // Run again after it stopped midway, it applies nothing twice.
          requestId: origin.aiActionId ?? randomUUID(),
        });
        return {
          applicationId: id,
          parts: parts.map(({ type, id, label, isNew }) => ({
            type,
            id,
            label,
            isNew,
          })),
        };
      },
    }),
  ];

  return MARKETPLACE_ACTIONS;
}
