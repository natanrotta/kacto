import { ErrorCodes } from "@shared/error/error-codes";
import { randomUUID } from "node:crypto";
import { contextCapacity } from "./context-capacity";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import {
  channelsFor,
  isFeatureActive,
  type PlatformFeature,
} from "@pingo/shared-types";
import type { ApiAccess } from "@modules/account/domain/entity/api-token.entity";
import type { IRecordCustomFieldsRepository } from "@modules/custom-fields/domain/repository/record-custom-fields-repository.interface";
import { recordCustomFieldsDTO } from "@modules/custom-fields/application/service/record-fields";
import { ListMessagesUseCase } from "@modules/conversations/application/use-case/conversations";
import type { ICacheProvider } from "@shared/provider/cache-provider.interface";
import { BadRequestError, ForbiddenError, ConflictError } from "@shared/error";
import {
  blocks,
  type Block,
  type ContextCondition,
  type ContextGetArgs,
} from "../dto/mcp-context-tool.dto";
import { cachedBlock, cachedFieldSets, fingerprint } from "./context-cache";
import type { ContextSource, TemplateHead } from "./context-source";
import type { createContextTools } from "./context-tools.service";
import type { createScheduledTools } from "./scheduled-messages-tools.service";
import { readableAnswer } from "./record-fields.service";

import { transcriptLine } from "./whatsapp-tools.service";
import { allowsTool } from "./tool-features";

export type ContextReaders = Pick<
  ReturnType<typeof createContextTools>,
  "dealsOf" | "historyOf" | "emailsOf" | "requestsOf"
> &
  Pick<ReturnType<typeof createScheduledTools>, "waitingInChat">;
export interface Reader {
  access: ApiAccess;
  agent: { id: string } | null;
}
type Projection = Partial<Record<Block, unknown>>;
type Versions = Partial<Record<Block, string>>;
interface Snapshot {
  blocks: Projection;
  versions: Versions;
  unchanged?: boolean;
  available?: Block[];
  templates?: { contact?: TemplateHead[]; deal?: TemplateHead[] };
}

function allowed(args: ContextGetArgs, { access, agent }: Reader) {
  const has = (key: PlatformFeature) =>
    !access.features || isFeatureActive(access.features, key);
  if (
    (args.dealId && !has("PIPELINE")) ||
    (args.contactId && !has("CONTACTS")) ||
    (args.chatId &&
      access.features &&
      !allowsTool(access.features, "chats_list", true))
  )
    throw new ForbiddenError();
  return blocks.filter((block) => {
    if (block.startsWith("contact.") && !has("CONTACTS")) return false;
    if (block === "contact.deals" && !has("PIPELINE")) return false;
    if (block.startsWith("deal.") && !args.dealId) return false;
    if (block.startsWith("chat.") && !args.chatId) return false;
    if (block === "pending" || block === "memory")
      return !!agent && has("AI_ACTIONS");
    if (block.endsWith(".tags")) return has("TAGS");
    if (block === "campaigns") return has("EMAIL_MARKETING") && has("CONTACTS");
    if (block === "chat.scheduled") return has("SCHEDULED_MESSAGES");
    return true;
  });
}

function select(args: ContextGetArgs, available: Block[]) {
  const defaults: Block[] = args.chatId
    ? ["chat.recent"]
    : args.dealId
      ? ["deal.state", "deal.notes"]
      : ["contact.profile", "contact.tags"];
  if (args.fields || args.templates || args.afterFieldId)
    defaults.push(args.dealId ? "deal.fields" : "contact.fields");
  const selected = new Set(
    args.include ?? defaults.filter((block) => available.includes(block)),
  );
  for (const block of selected)
    if (!available.includes(block))
      throw new BadRequestError(
        "Block unavailable for this subject or connection: " + block,
      );
  if (
    (args.fields || args.templates || args.afterFieldId) &&
    !selected.has("contact.fields") &&
    !selected.has("deal.fields")
  )
    throw new BadRequestError("Select a fields block to filter fields.");
  return selected;
}

function stale(): never {
  throw new ConflictError(
    "CONTEXT_STALE: refresh context_get and reassess before acting.",
    undefined,
    ErrorCodes.CONTEXT_STALE,
  );
}

@injectable()
export class ContextService {
  constructor(
    @inject(DI_TOKENS.ContextSource) private readonly source: ContextSource,
    @inject(DI_TOKENS.CacheProvider) private readonly cache: ICacheProvider,
    @inject(DI_TOKENS.RecordCustomFieldsRepository)
    private readonly records: IRecordCustomFieldsRepository,
    @inject(ListMessagesUseCase)
    private readonly messages: Pick<ListMessagesUseCase, "execute">,
    @inject(DI_TOKENS.ContextReaders) private readonly lookups: ContextReaders,
  ) {}

  async read(args: ContextGetArgs, reader: Reader): Promise<Snapshot> {
    // Never join a stale in-flight read while checking a write.
    return contextCapacity.run(
      reader.access.accountId,
      fingerprint([args, reader.access, reader.agent?.id]),
      () => this.assemble(args, reader),
    );
  }
  private async assemble(
    args: ContextGetArgs,
    reader: Reader,
  ): Promise<Snapshot> {
    const { access, agent } = reader;
    const { accountId } = access;
    if (access.features && !allowsTool(access.features, "context_get", true))
      throw new ForbiddenError();
    const available = allowed(args, reader);
    const discovery = args.view === "available";
    const selected = discovery
      ? new Set(
          available.filter(
            (b) => b === "contact.fields" || b === "deal.fields",
          ),
        )
      : select(args, available);
    const readHead = () =>
      this.source.head(
        accountId,
        args,
        selected,
        agent?.id,
        access.features ? channelsFor(access.features) : undefined,
      );
    const head = await readHead();
    const { contactId } = head;
    if (discovery)
      return {
        available: contactId
          ? available
          : available.filter(
              (b) => !b.startsWith("contact.") && b !== "campaigns",
            ),
        templates: { contact: head.contactTemplates, deal: head.dealTemplates },
        blocks: {},
        versions: {},
      };

    const { chatId, dealId } = args;
    const values: Projection = { ...head.live };
    const tasks: Promise<void>[] = [];
    // Check after a miss, before publishing data read outside the head's
    // statement snapshot. A stale in-flight read must never populate a key.
    const check = async () => {
      if (fingerprint(await readHead()) !== fingerprint(head)) stale();
    };
    const add = (key: Block, load: () => Promise<unknown>) => {
      if (selected.has(key))
        tasks.push(
          load().then((data) => {
            values[key] = data;
          }),
        );
    };
    const fields = async (
      kind: "deal" | "contact",
      id: string | null,
      links: TemplateHead[] = [],
    ) => {
      if (!id) return { items: [], more: false };
      const sets = await cachedFieldSets(
        this.cache,
        [accountId, kind, id],
        links,
        async (ids) => {
          const found = await this.records.find({ accountId, kind, id }, ids);
          if (
            !found ||
            ids.some((k) => !found.templates.some((t) => t.id === k))
          )
            stale();
          return recordCustomFieldsDTO(found).templates.flatMap((template) =>
            template.fields.map((field) => ({
              templateId: template.id,
              fieldId: field.id,
              label: field.label,
              value: readableAnswer(field, field.value),
            })),
          );
        },
        check,
      );
      const selectedFields = sets
        .flat()
        .filter((f) =>
          args.fields
            ? args.fields.includes(f.fieldId)
            : !!args.templates || f.value !== null,
        );
      const start = args.afterFieldId
        ? selectedFields.findIndex((f) => f.fieldId === args.afterFieldId) + 1
        : 0;
      if (args.afterFieldId && !start) stale();
      const items = [];
      let bytes = 0;
      for (const field of selectedFields.slice(start, start + 30)) {
        const size = Buffer.byteLength(JSON.stringify(field));
        if (bytes + size > 24 * 1024 && items.length) break;
        if (size > 24 * 1024)
          throw new BadRequestError("Field exceeds the compact response limit");
        bytes += size;
        items.push(field);
      }
      const more = selectedFields.length > start + items.length;
      return {
        items,
        more,
        ...(more && {
          nextFieldId: items.at(-1)!.fieldId,
          remainingVersion: fingerprint(
            selectedFields.slice(start + items.length),
          ),
        }),
      };
    };
    add("contact.fields", () =>
      fields("contact", contactId, head.contactTemplates),
    );
    add("deal.fields", () => fields("deal", dealId!, head.dealTemplates));
    add("chat.recent", async () => {
      const chat = head.chat!;
      const recent = await cachedBlock(
        this.cache,
        "transcript",
        [accountId, chatId, chat.deviceId, head.messages],
        async () => {
          const page = await this.messages.execute(accountId, chat.deviceId, {
            chatId: chatId!,
            limit: 3,
          });
          return [...page.messages]
            .reverse()
            .map((m) => ({ id: m.id, text: transcriptLine(m, 500) }));
        },
        check,
      );
      return {
        id: chatId,
        ...chat,
        windowOpen:
          chat.type === "WHATSAPP" ||
          (!!chat.windowClosesAt &&
            Date.parse(chat.windowClosesAt) > Date.now()),
        recent,
      };
    });
    add("chat.scheduled", () => this.lookups.waitingInChat(accountId, chatId!));
    add("contact.deals", async () =>
      contactId ? this.lookups.dealsOf(accountId, contactId, dealId) : [],
    );
    add("contact.history", async () =>
      contactId ? this.lookups.historyOf(access, contactId) : [],
    );
    add("campaigns", async () =>
      contactId ? this.lookups.emailsOf(access, contactId) : [],
    );
    add("pending", () =>
      this.lookups.requestsOf(reader, {
        contactId: args.contactId ?? null,
        dealIds: dealId ? [dealId] : [],
        chatIds: chatId ? [chatId] : [],
      }),
    );
    await Promise.all(tasks);

    const result: Snapshot = { blocks: {}, versions: {} };
    for (const block of selected) {
      const stamp = fingerprint([
        accountId,
        agent?.id,
        chatId,
        dealId,
        contactId,
        block,
        values[block],
      ]);
      result.versions[block] = stamp;
      if (args.since?.[block] !== stamp) result.blocks[block] = values[block];
    }
    if (!Object.keys(result.blocks).length) result.unchanged = true;
    return result;
  }

  async check(condition: ContextCondition, reader: Reader) {
    const { versions, ...refs } = condition;
    const include = Object.keys(versions) as Block[];
    const now = await contextCapacity.run(
      reader.access.accountId,
      randomUUID(),
      () => this.assemble({ ...refs, include }, reader),
    );
    if (include.some((b) => versions[b] !== now.versions[b])) stale();
  }
}
