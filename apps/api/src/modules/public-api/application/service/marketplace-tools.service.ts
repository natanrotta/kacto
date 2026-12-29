import {
  MARKETPLACE_AREAS,
  type MarketplacePartDTO,
} from "@pingo/shared-types";
import {
  GetMarketplaceModelUseCase,
  ListMarketplaceModelsUseCase,
} from "@modules/marketplace/application/use-case/models";
import {
  APPLICABLE_KINDS,
  MarketplaceModelsGetArgsSchema,
  MarketplaceModelsListArgsSchema,
  MODELS_PAGE,
} from "@modules/public-api/application/dto/mcp-marketplace-tool.dto";
import { BadRequestError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { excerptOf } from "./email-excerpt";
import { connectionSeat } from "./marketplace-seat";
import {
  flag,
  list,
  nullable,
  number,
  optional,
  record,
  text,
} from "./output-schema";
import { readTool } from "./read-tool.builder";
import { wholeUntrusted } from "./tool-answer";
import { READS } from "./tool-hints";
import type { WhatsAppTool } from "./whatsapp-tools.service";

const model = { key: text, kind: text, area: text, name: text };

const fold = (value: string): string =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** What is inside a piece, in the words a person would read. */
function insideOf(part: MarketplacePartDTO) {
  switch (part.type) {
    case "pipeline":
      return { stages: part.stages.map(({ name }) => name) };
    case "fieldTemplate":
      return {
        record: part.record,
        fields: part.fields.map(({ label }) => label),
        ...(part.isSensitive && { isSensitive: true }),
        ...(part.isArchived && { isArchived: true }),
      };
    case "email":
      return {
        subject: part.subject,
        format: part.format,
        ...(part.day !== undefined && { day: part.day }),
        ...(part.body && { excerpt: excerptOf(part.body) ?? "" }),
      };
    default:
      return {};
  }
}
export function createMarketplaceTools(deps: {
  listMarketplaceModels: () => ListMarketplaceModelsUseCase;
  getMarketplaceModel: () => GetMarketplaceModelUseCase;
}) {
  /**
   * The ready-made models of the marketplace, for an agent to find one and see
   * what it would create here. Applying one is an action
   * (`action/marketplace.action.ts`): a person always approves it.
   */
  const MARKETPLACE_TOOLS: WhatsAppTool[] = [
    readTool({
      name: "marketplace_models_list",
      hints: READS,
      title: "List marketplace models",
      description:
        "Ready-made models to create in the account: pipelines, custom fields, lost reasons, tags, e-mail templates, and kits with several of them. Written in Brazilian Portuguese. Each has a key, for marketplace_models_get, and appliedAt when the account already applied it. Search looks for every word in the name and the description. Pass nextCursor back as cursor for the next page. Models of agents are not here: only a person applies them, on the dashboard.",
      properties: {
        kind: { type: "string", enum: APPLICABLE_KINDS },
        area: {
          type: "string",
          enum: [...MARKETPLACE_AREAS],
          description:
            "Where in the business it helps; segment is by industry.",
        },
        search: { type: "string", description: "Words in Portuguese." },
        cursor: { type: "string" },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MODELS_PAGE.max,
          default: MODELS_PAGE.default,
        },
      },
      args: MarketplaceModelsListArgsSchema,
      output: record({
        total: number,
        models: list(
          record({ ...model, description: text, appliedAt: nullable(text) }),
        ),
        nextCursor: nullable(text),
      }),
      run: async ({ kind, area, search = "", cursor, limit }, { access }) => {
        const words = fold(search).split(/\s+/).filter(Boolean);
        const { models } = await deps
          .listMarketplaceModels()
          .execute(access.accountId, connectionSeat(access.features));
        const found = models.filter((each) => {
          const read = fold(`${each.name} ${each.description}`);
          return (
            (!kind || each.kind === kind) &&
            (!area || each.area === area) &&
            words.every((word) => read.includes(word))
          );
        });
        const start = cursor
          ? found.findIndex(({ key }) => key === cursor) + 1
          : 0;
        if (cursor && start === 0) {
          throw new BadRequestError(
            "cursor: not from this list. Start again without it",
            undefined,
            ErrorCodes.BAD_REQUEST,
          );
        }
        const page = found.slice(start, start + limit);
        return wholeUntrusted({
          total: found.length,
          models: page.map(
            ({ key, kind, area, name, description, lastApplied }) => ({
              key,
              kind,
              area,
              name,
              description,
              appliedAt: lastApplied?.at ?? null,
            }),
          ),
          nextCursor:
            start + limit < found.length ? (page.at(-1)?.key ?? null) : null,
        });
      },
    }),

    readTool({
      name: "marketplace_models_get",
      hints: READS,
      title: "See a marketplace model",
      description:
        "What applying a model would do in this account now, piece by piece: its key (to leave it out with skip), the name it would get, and what is inside it. With isNew false the account already has it and it is used as it is; with isBlocked this connection cannot create it and it stays out. fieldRoom is how many more custom field templates fit in the account.",
      properties: {
        key: { type: "string", description: "From marketplace_models_list." },
      },
      required: ["key"],
      args: MarketplaceModelsGetArgsSchema,
      output: record({
        model: record({ ...model, description: text }),
        parts: list(
          record({
            key: text,
            type: text,
            label: text,
            isNew: flag,
            isBlocked: optional(flag),
            stages: optional(list(text)),
            record: optional(text),
            fields: optional(list(text)),
            isSensitive: optional(flag),
            isArchived: optional(flag),
            subject: optional(text),
            format: optional(text),
            day: optional(number),
            excerpt: optional(text),
          }),
        ),
        fieldRoom: optional(number),
      }),
      run: async ({ key }, { access }) => {
        const { model, parts, fieldRoom } = await deps
          .getMarketplaceModel()
          .execute(access.accountId, connectionSeat(access.features), key);
        const { kind, area, name, description } = model;
        return wholeUntrusted({
          model: { key, kind, area, name, description },
          parts: parts.map((part) => ({
            key: part.key,
            type: part.type,
            label: part.label,
            isNew: part.isNew,
            ...(part.isBlocked && { isBlocked: true }),
            ...insideOf(part),
          })),
          ...(fieldRoom && { fieldRoom: fieldRoom.account }),
        });
      },
    }),
  ];

  return MARKETPLACE_TOOLS;
}
