import { inject, injectable } from "tsyringe";
import type { TemplateSyncDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { OfficialMetaService } from "@modules/whatsapp-official/application/service/official-meta.service";
import type {
  IMetaCloudApi,
  MetaTemplate,
  MetaTemplatesPage,
} from "@modules/whatsapp-official/domain/provider/meta-cloud-api.interface";
import type { IMessageTemplatesRepository } from "@modules/whatsapp-official/domain/repository/message-templates-repository.interface";
import type { IOfficialAccountsRepository } from "@modules/whatsapp-official/domain/repository/official-accounts-repository.interface";
import { MetaApiError } from "@modules/whatsapp-official/domain/value-object/meta-error";
import type { IJobQueue } from "@shared/provider";
import { ServiceUnavailableError } from "@shared/error";
import { metaErrorRule, type MetaErrorReason } from "@kacto/shared-types";
export const TEMPLATE_QUEUE = "meta-template-import";

/** Far past what a WABA has (Meta's limit is in the hundreds, 100 a page):
 *  a cursor that never ends must not hold the request forever. */
export const MAX_TEMPLATE_PAGES = 50;

/**
 * Imports every template of a WABA from Meta, page after page, and saves them
 * at once (`saveImport`): an import that stops halfway saves nothing. Manual requests and webhooks both use the queue. In this process one import runs at a time per WABA: who asks while
 * one runs gets that one. The worker retries transient refusals.
 */
@injectable()
export class TemplateImportService {
  private readonly running = new Map<string, Promise<TemplateSyncDTO | null>>();

  constructor(
    @inject(DI_TOKENS.MessageTemplatesRepository)
    private readonly templates: IMessageTemplatesRepository,
    @inject(DI_TOKENS.OfficialAccountsRepository)
    private readonly accounts: IOfficialAccountsRepository,
    @inject(DI_TOKENS.MetaCloudApi)
    private readonly meta: IMetaCloudApi,
    @inject(DI_TOKENS.OfficialMetaService)
    private readonly official: OfficialMetaService,
    @inject(DI_TOKENS.JobQueue)
    private readonly queue: IJobQueue,
  ) {}

  /** The finished import; null when the WABA is gone. An error that is not
   *  Meta's (the database) is thrown. */
  import(officialAccountId: string): Promise<TemplateSyncDTO | null> {
    const current = this.running.get(officialAccountId);
    if (current) return current;
    const run = this.run(officialAccountId).finally(() => {
      this.running.delete(officialAccountId);
    });
    this.running.set(officialAccountId, run);
    return run;
  }

  /** Wait for durable acceptance before acknowledging the webhook. The queue
   * coalesces repeated notifications and keeps one follow-up during a run. */
  async importLater(officialAccountId: string): Promise<void> {
    try {
      await this.queue.enqueue(
        TEMPLATE_QUEUE,
        { officialAccountId },
        { key: officialAccountId },
      );
    } catch {
      throw new ServiceUnavailableError("Template queue unavailable", {
        retryAfter: 5,
      });
    }
  }

  async importQueued(officialAccountId: string): Promise<void> {
    // A previous import may have read the old state before the event.
    await this.running.get(officialAccountId)?.catch(() => undefined);
    let result: TemplateSyncDTO | null;
    try {
      result = await this.import(officialAccountId);
    } catch (error) {
      // The prior DONE must not resurface when retries are exhausted.
      // The catalog reports PENDING while another attempt is scheduled.
      await this.templates.failImport(
        officialAccountId,
        "unknown_error",
        new Date(),
      );
      throw error;
    }
    if (
      result?.status === "FAILED" &&
      result.errorReason &&
      metaErrorRule(result.errorReason as MetaErrorReason).retry
    ) {
      throw new ServiceUnavailableError("Retry template import");
    }
  }

  private async run(
    officialAccountId: string,
  ): Promise<TemplateSyncDTO | null> {
    const credentials = await this.accounts.findAccountCredentialsInternal(
      officialAccountId,
      "templates",
    );
    if (!credentials) return null; // deleted just now, with its templates
    const startedAt = new Date();
    const fetched: MetaTemplate[] = [];
    let cursor: string | null = null;
    try {
      for (let page = 0; page < MAX_TEMPLATE_PAGES; page++) {
        const current: string | null = cursor;
        const { templates, nextCursor }: MetaTemplatesPage =
          await this.official.call(credentials, (token) =>
            this.meta.listTemplates(token, credentials.wabaId, current),
          );
        fetched.push(...templates);
        cursor = nextCursor;
        if (cursor === null) break;
      }
    } catch (error) {
      if (!(error instanceof MetaApiError)) throw error;
      return this.templates.failImport(
        officialAccountId,
        error.reason,
        new Date(),
      );
    }
    if (cursor !== null) {
      // Never saves a part as if it were all: what it missed would be removed.
      return this.templates.failImport(
        officialAccountId,
        "unknown_error",
        new Date(),
      );
    }
    return this.templates.saveImport(
      officialAccountId,
      fetched,
      startedAt,
      new Date(),
    );
  }
}
