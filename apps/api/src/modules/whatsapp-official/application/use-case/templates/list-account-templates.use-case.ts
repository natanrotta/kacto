import { PAGE_SIZE } from "@kacto/shared-types";
import { scopedCursor, cursorScope } from "@shared/util/page-cursor";
import type { ListAccountTemplatesQuery } from "../../dto/template.dto";
import type {
  AccountTemplateFilter,
  TemplateFacets,
} from "../../../domain/repository/message-templates-repository.interface";
const statuses = {
  approved: ["APPROVED"],
  pending: ["PENDING", "IN_APPEAL"],
  rejected: ["REJECTED"],
  paused: ["PAUSED", "DISABLED", "LIMIT_EXCEEDED"],
};
import { position, encodePosition } from "./template-position";
import { inject, injectable } from "tsyringe";
import {
  ACCOUNT_TEMPLATES_LIMIT,
  TEMPLATE_SENDS_DAYS,
  type AccountTemplatesDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IMessageTemplatesRepository } from "@modules/whatsapp-official/domain/repository/message-templates-repository.interface";
import type {
  IOfficialAccountsRepository,
  OfficialAccountSummary,
} from "@modules/whatsapp-official/domain/repository/official-accounts-repository.interface";
import type { IJobStatus } from "@shared/provider";
import { TEMPLATE_QUEUE } from "../../service/template-import.service";
import {
  pendingSync,
  summarizeSyncs,
} from "@modules/whatsapp-official/domain/value-object/template-sync-summary";
import { officialAccountPages } from "./official-account-pages";
import type { TemplateSyncDTO } from "@kacto/shared-types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The templates of every official device of the account, or of the WABA of
 *  one, with their sends of the last days. Even when the official API is off:
 *  they were imported before. */
@injectable()
export class ListAccountTemplatesUseCase {
  constructor(
    @inject(DI_TOKENS.OfficialAccountsRepository)
    private readonly accounts: IOfficialAccountsRepository,
    @inject(DI_TOKENS.MessageTemplatesRepository)
    private readonly templates: IMessageTemplatesRepository,
    @inject(DI_TOKENS.JobQueue) private readonly jobs: IJobStatus,
  ) {}

  async find(accountId: string, deviceId: string, id: string) {
    for await (const accounts of officialAccountPages(
      this.accounts,
      accountId,
      deviceId,
    )) {
      return (
        await this.templates.find(accounts[0]!.officialAccountId, id)
      )?.toJSON();
    }
    return undefined;
  }

  async page(
    accountId: string,
    deviceId: string | null,
    {
      limit = PAGE_SIZE,
      cursor,
      search,
      status,
      language,
      category,
    }: Partial<ListAccountTemplatesQuery> = {},
    dashboard = false,
  ) {
    const scope = scopedCursor(
      cursorScope(
        "official-account-templates",
        accountId,
        deviceId,
        search,
        status,
        language,
        category,
      ),
    );
    const after = cursor ? position(scope.decode(cursor)) : undefined;
    const {
      templates: items,
      sync,
      truncated,
      facets,
    } = await this.execute(
      accountId,
      deviceId,
      new Date(),
      limit,
      after,
      search || status || language || category
        ? {
            search,
            category,
            language,
            ...(status && { statuses: statuses[status] }),
          }
        : undefined,
      dashboard && !cursor,
    );
    const last = items.at(-1);
    return {
      items,
      ...(facets && { facets }),
      sync,
      meta: {
        mode: "cursor" as const,
        limit,
        nextCursor:
          truncated && last ? scope.encode(encodePosition(last)) : null,
      },
    };
  }

  async execute(
    accountId: string,
    deviceId: string | null,
    now = new Date(),
    limit = ACCOUNT_TEMPLATES_LIMIT,
    after?: [string, string, string],
    filters?: AccountTemplateFilter,
    includeFacets = false,
  ): Promise<
    AccountTemplatesDTO & {
      facets?: TemplateFacets & { wabaId: string | null };
    }
  > {
    let facets: TemplateFacets | undefined;
    let only: string | null | undefined;
    const since = new Date(now.getTime() - TEMPLATE_SENDS_DAYS * DAY_MS);
    const byId = new Map<string, OfficialAccountSummary>();
    let found:
      | Awaited<ReturnType<IMessageTemplatesRepository["listByAccount"]>>
      | undefined;
    let wanted = new Set<string>();
    let sync: TemplateSyncDTO | null = null;
    let missing = false;
    let pending: Date | null = null;
    for await (const wabas of officialAccountPages(
      this.accounts,
      accountId,
      deviceId,
    )) {
      const scope = deviceId === null ? null : wabas[0]!.officialAccountId;
      const ids = wabas.map((waba) => waba.officialAccountId);
      // Read pending work before the final state so that a job completing
      // during this request cannot leave the client with a stale success.
      pending ??= await this.jobs.oldestPending(TEMPLATE_QUEUE, ids);
      for (const account of wabas)
        only = only === undefined ? account.wabaId : null;
      const [page, syncs, summary] = await Promise.all([
        found ??
          (filters || after
            ? this.templates.listByAccount(
                accountId,
                scope,
                limit + 1,
                after,
                filters,
              )
            : this.templates.listByAccount(accountId, scope, limit + 1)),
        pending
          ? new Map<string, TemplateSyncDTO>()
          : this.templates.lastSyncs(ids),
        includeFacets && !found
          ? this.templates.facets(accountId, scope)
          : undefined,
      ]);
      facets ??= summary;
      if (!found) {
        found = page;
        wanted = new Set(page.map((item) => item.officialAccountId));
      }
      for (const waba of wabas)
        if (wanted.has(waba.officialAccountId))
          byId.set(waba.officialAccountId, waba);
      if (syncs.size < wabas.length) missing = true;
      sync = summarizeSyncs([...(sync ? [sync] : []), ...syncs.values()]);
    }
    if (!found) return { templates: [], truncated: false, sync: null };
    const truncated = found.length > limit;
    const templates = found.slice(0, limit);
    const sends = templates.length
      ? await this.templates.countSends(
          accountId,
          since,
          deviceId,
          templates.map((template) => template.id),
        )
      : new Map<string, number>();
    return {
      ...(facets && { facets: { ...facets, wabaId: only ?? null } }),
      templates: templates.flatMap((template) => {
        const waba = byId.get(template.officialAccountId);
        if (!waba) return [];
        return [
          {
            ...template.toJSON(),
            metaTemplateId: template.metaTemplateId,
            wabaId: waba.wabaId,
            deviceIds: waba.deviceIds,
            recentSends: sends.get(template.id) ?? 0,
          },
        ];
      }),
      truncated,
      sync: pending
        ? pendingSync(pending)
        : missing && sync?.status !== "FAILED"
          ? null
          : sync,
    };
  }
}
