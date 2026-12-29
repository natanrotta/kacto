import type { createFieldReader } from "@modules/public-api/application/service/record-fields.service";
import { LEGACY_DEAL_LIMIT as DEAL_PAGE_SIZE } from "@modules/pipeline/application/dto/deal.dto";
import {
  dealsGetOutput,
  dealsHistoryOutput,
  notesPageOutput,
  dealsListOutput,
  dealsLostReasonsOutput,
  pipelinesListOutput,
} from "./crm-outputs";
import { READS } from "@modules/public-api/application/service/tool-hints";

import {
  type AccountEventDTO,
  type PlatformFeature,
  PLATFORM_FEATURES,
  channelsFor,
  DEAL_SORTS,
  DEAL_STATUSES,
} from "@pingo/shared-types";
import { ListContactChatsUseCase } from "@modules/conversations/application/use-case/conversations";
import {
  GetDealHistoryUseCase,
  GetDealUseCase,
  ListDealNotesUseCase,
  SearchDealsUseCase,
} from "@modules/pipeline/application/use-case/deals";
import { ListPipelineGroupsUseCase } from "@modules/pipeline/application/use-case/groups";
import { ListLostReasonsUseCase } from "@modules/pipeline/application/use-case/lost-reasons";
import { GetPipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import {
  DealsGetArgsSchema,
  DealsHistoryArgsSchema,
  DealsListArgsSchema,
  DealsLostReasonsArgsSchema,
} from "@modules/public-api/application/dto/mcp-crm-tool.dto";
import { assigneeFilterOf } from "./assignee-argument";
import { allowsTool } from "./tool-features";
import { EventReader } from "@modules/activity/domain/value-object/event-reader";

import { readTool } from "./read-tool.builder";
import { cursorTool } from "./cursor-tool";
import { untrusted, untrustedPage, wholeUntrusted } from "./tool-answer";
import type { WhatsAppTool } from "./whatsapp-tools.service";

/** The last lines of the history that `deals_get` brings along. */
const RECENT_EVENTS = 10;
const RECENT_NOTES = 10;
/** Characters of a note in a history, which may have two hundred of them. */
const HISTORY_TEXT = 500;
/** The contact's chats that `deals_get` brings along. */
const CONTACT_CHATS = 10;

function visibleEvents(
  events: AccountEventDTO[],
  features?: PlatformFeature[],
) {
  if (!features) return events;
  const reader = new EventReader(features);
  return events.filter((event) => reader.reads(event));
}
export function createDealsTools(deps: {
  listDealNotes: () => ListDealNotesUseCase;
  getDealHistory: () => GetDealHistoryUseCase;
  listPipelineGroups: () => ListPipelineGroupsUseCase;
  getPipeline: () => GetPipelineUseCase;
  searchDeals: () => SearchDealsUseCase;
  getDeal: () => GetDealUseCase;
  listContactChats: () => ListContactChatsUseCase;
  listLostReasons: () => ListLostReasonsUseCase;
  customFieldsOf: ReturnType<typeof createFieldReader>["customFieldsOf"];
}) {
  const { customFieldsOf } = deps;

  const listNotes = () => deps.listDealNotes();
  const historyOf = () => deps.getDealHistory();
  const DEAL_ID = { type: "string", description: "From deals_list." };

  /**
   * The account's pipelines and deals, for an agent to read. What changes them
   * is an action (`action/deals.action.ts`): it goes through the agent's policy.
   */
  const DEALS_TOOLS: WhatsAppTool[] = [
    readTool({
      name: "pipelines_list",
      hints: READS,
      output: pipelinesListOutput,
      title: "List pipelines and stages",
      description:
        "Lists the account's groups of pipelines, each pipeline with its stages in board order (the first one is where deals enter, the last one holds the won and lost deals) and how many deals each stage holds. Start here: the other deal tools take these ids. Pass meta.nextCursor as cursor for more, merging groups by id. Restart on conflict.",
      ...cursorTool,
      run: async (query, { access }) => {
        const { accountId } = access;
        const { items: groups, meta } = await deps
          .listPipelineGroups()
          .execute(accountId, query);
        const ids = groups.flatMap((group) =>
          group.pipelines.map((pipeline) => pipeline.id),
        );
        const stages = await deps
          .getPipeline()
          .stagesByPipeline(accountId, ids);
        return untrustedPage(
          groups.map((group) => ({
            ...group,
            pipelines: group.pipelines.map((pipeline) => ({
              ...pipeline,
              stages: stages.get(pipeline.id) ?? [],
            })),
          })),
          meta,
        );
      },
    }),

    readTool({
      name: "deals_list",
      hints: READS,
      output: dealsListOutput,
      title: "List the deals of a pipeline",
      description: `Lists deals of a pipeline, ${DEAL_PAGE_SIZE} at most per page, each with its contact, tags, value, status and assignee: of one stage (stageId) or, without it, of the whole pipeline. Filter by contact (contactId), status, tags (any of them, the contact's or the deal's), assignee (me: yours; user; none; or an agent's id), search (part of the contact's name, email or phone) and stoppedDays (in their stage for at least that many days; add statuses: ["OPEN"] to leave out the closed ones). Sort: manual is the board's order (the default of one stage); longestInStage (the default of the whole pipeline) and shortestInStage go by the time in the stage. Pass nextCursor back as cursor, with the same sort, for the next page.`,
      properties: {
        pipelineId: { type: "string", description: "From pipelines_list." },
        stageId: {
          type: "string",
          description: "From pipelines_list. Absent: every stage.",
        },
        contactId: { type: "string", description: "From contacts_list." },
        stoppedDays: {
          type: "integer",
          minimum: 0,
          description: "In the stage for at least this many days.",
        },
        search: { type: "string" },
        tagIds: {
          type: "array",
          items: { type: "string" },
          description: "Tag ids, from tags_list.",
        },
        statuses: {
          type: "array",
          items: { type: "string", enum: [...DEAL_STATUSES] },
          description:
            "Won and lost deals are in the last stage. Absent: every status.",
        },
        assignee: {
          anyOf: [
            { type: "string", enum: ["me", "user", "none"] },
            {
              type: "object",
              properties: {
                agentId: { type: "string", description: "From agents_list." },
              },
              required: ["agentId"],
              additionalProperties: false,
            },
          ],
        },
        sort: { type: "string", enum: [...DEAL_SORTS] },
        cursor: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: DEAL_PAGE_SIZE },
      },
      required: ["pipelineId"],
      args: DealsListArgsSchema,
      run: async ({ assignee, sort, ...args }, { access, agent }) => {
        return wholeUntrusted(
          await deps.searchDeals().execute({
            ...args,
            sort: sort ?? (args.stageId ? "manual" : "longestInStage"),
            assignee: assigneeFilterOf(assignee, agent),
            accountId: access.accountId,
          }),
        );
      },
    }),

    readTool({
      name: "deals_get",
      hints: READS,
      output: dealsGetOutput,
      title: "Get a deal",
      description: `One deal by its id: contact, pipeline and stage ids, status, value, tags, assignee, its custom fields with their answers (deals_set_fields writes them), the contact's chats on visible inbox channels (id, device, last message time, assignee; ${CONTACT_CHATS} at most), the last ${RECENT_NOTES} notes written in it by members and agents (deals_notes_add writes one) and the last ${RECENT_EVENTS} lines of its history, both newest first. Page through contacts_chats, deals_notes_list and deals_history for more.`,
      properties: { dealId: DEAL_ID },
      required: ["dealId"],
      args: DealsGetArgsSchema,
      run: async ({ dealId }, { access }) => {
        const { accountId } = access;
        const deal = await deps.getDeal().execute(accountId, dealId);
        const [{ events }, chats, notes, customFields] = await Promise.all([
          historyOf().execute({
            accountId,
            dealId,
            limit: RECENT_EVENTS,
            page: {
              reader: new EventReader(access.features ?? PLATFORM_FEATURES),
            },
          }),
          !access.features || allowsTool(access.features, "chats_list", true)
            ? deps.listContactChats().execute({
                accountId,
                contactId: deal.contact.id,
                limit: CONTACT_CHATS,
                types: access.features && channelsFor(access.features),
              })
            : undefined,
          listNotes().execute({
            accountId,
            dealIds: [dealId],
            limit: RECENT_NOTES,
          }),
          customFieldsOf({ kind: "deal", accountId, id: dealId }),
        ]);
        return wholeUntrusted({
          deal,
          customFields,
          chats,
          notes,
          recentEvents: visibleEvents(events, access.features),
        });
      },
    }),

    readTool({
      name: "deals_history",
      hints: READS,
      output: dealsHistoryOutput,
      title: "A deal's history",
      description: `What happened to a deal, the newest first: created, moved between stages, won, lost, reopened, who took it or passed it on, the notes written in it (their texts are in notes, by noteId, cut at ${HISTORY_TEXT} characters; deals_get has the last ones whole), chats started, and the actions that waited for the user. 100 lines by default, 200 at most. Pass nextCursor as cursor until null. Read full notes with deals_notes_list.`,
      properties: {
        dealId: DEAL_ID,
        cursor: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200 },
      },
      required: ["dealId"],
      args: DealsHistoryArgsSchema,
      run: async ({ cursor, ...args }, { access }) => {
        const history = await historyOf().execute({
          ...args,
          accountId: access.accountId,
          page: {
            cursor,
            reader: new EventReader(access.features ?? PLATFORM_FEATURES),
          },
        });
        return untrusted(
          {
            ...history,
            nextCursor: history.nextCursor ?? null,
            events: visibleEvents(history.events, access.features),
          },
          HISTORY_TEXT,
        );
      },
    }),

    readTool({
      name: "deals_notes_list",
      title: "Full deal notes",
      hints: READS,
      output: notesPageOutput,
      description:
        "Full notes on one deal, newest first, with authors. Pass nextCursor as cursor until null. Default 20, maximum 50.",
      properties: {
        dealId: DEAL_ID,
        cursor: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      required: ["dealId"],
      args: DealsHistoryArgsSchema.extend({
        limit: DealsHistoryArgsSchema.shape.limit.unwrap().max(50).default(20),
      }),
      run: async (args, { access }) =>
        wholeUntrusted(
          await listNotes().page({ ...args, accountId: access.accountId }),
        ),
    }),

    readTool({
      name: "deals_lost_reasons",
      hints: READS,
      output: dealsLostReasonsOutput,
      title: "List lost reasons",
      description:
        "Lists the account's reasons for a lost deal, by label. deals_set_status takes the id of one. Pass nextCursor back as cursor for the next page.",
      properties: {
        search: { type: "string", description: "A piece of the label." },
        cursor: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      },
      args: DealsLostReasonsArgsSchema,
      run: async (args, { access }) =>
        wholeUntrusted(
          await deps.listLostReasons().execute({
            ...args,
            accountId: access.accountId,
            allowLegacyCursor: true,
          }),
        ),
    }),
  ];

  return DEALS_TOOLS;
}
