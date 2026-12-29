import type { TemplatePage } from "../domain/repository/email-templates-repository.interface";
import { CATALOG_BATCH } from "@shared/util/catalog-batch";
import { randomUUID } from "node:crypto";
import type { EmailFormat } from "@kacto/shared-types";
import {
  EmailTemplate,
  type EmailTemplateProps,
} from "@modules/email-marketing/domain/entity/email-template.entity";
import type {
  EmailTemplateChanges,
  EmailTemplateData,
  IEmailTemplatesRepository,
} from "@modules/email-marketing/domain/repository/email-templates-repository.interface";

type Row = EmailTemplateProps & { deletedAt: Date | null };

/** A template as a campaign reads it: deleted ones too. */
export interface TemplateLookup {
  findAnyInternal(
    id: string,
  ): { name: string; format: EmailFormat; deleted: boolean } | null;
}

/** In-memory templates for specs; a deleted one is never read. */
export class InMemoryEmailTemplatesRepository
  implements IEmailTemplatesRepository, TemplateLookup
{
  readonly rows = new Map<string, Row>();
  private clock = Date.parse("2026-01-01T12:00:00Z");

  private tick(): Date {
    this.clock += 1000;
    return new Date(this.clock);
  }

  seed(overrides: Partial<Row> = {}): EmailTemplate {
    const now = this.tick();
    const row = {
      id: randomUUID(),
      accountId: "account-1",
      name: `Template ${this.rows.size + 1}`,
      subject: "Oi, tudo bem?",
      format: "HTML",
      text: null,
      html: '<p>Oi</p><a href="https://cuidda.digital">Ir</a>',
      campaignCount: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      ...overrides,
    } as Row;
    this.rows.set(row.id, row);
    return new EmailTemplate(row);
  }

  findAnyInternal(id: string) {
    const row = this.rows.get(id);
    return row
      ? {
          name: row.name,
          format: row.format,
          deleted: row.deletedAt !== null,
        }
      : null;
  }

  private live(accountId: string, id: string): Row | null {
    const row = this.rows.get(id);
    return row && row.accountId === accountId && !row.deletedAt ? row : null;
  }

  async listSummaries(accountId: string, page: TemplatePage) {
    return (await this.list(accountId, page)).map((row) => {
      const { id, name, subject, format, createdAt, updatedAt, campaignCount } =
        row.toJSON();
      return { id, name, subject, format, createdAt, updatedAt, campaignCount };
    });
  }
  async list(
    accountId: string,
    { take, before, search }: TemplatePage = { take: 21 },
  ): Promise<EmailTemplate[]> {
    return [...this.rows.values()]
      .filter((row) => row.accountId === accountId && !row.deletedAt)
      .filter(
        (row) =>
          !before ||
          row.updatedAt < before.at ||
          (+row.updatedAt === +before.at && row.id < before.id),
      )
      .filter(
        (row) =>
          !search ||
          [row.name, row.subject].some((val) =>
            val.toLowerCase().includes(search.toLowerCase()),
          ),
      )
      .sort(
        (a, b) =>
          b.updatedAt.getTime() - a.updatedAt.getTime() ||
          b.id.localeCompare(a.id),
      )
      .slice(0, take)
      .map((row) => new EmailTemplate(row));
  }

  async findById(accountId: string, id: string): Promise<EmailTemplate | null> {
    const row = this.live(accountId, id);
    return row ? new EmailTemplate(row) : null;
  }

  async names(
    accountId: string,
    after?: string,
  ): Promise<{ id: string; name: string }[]> {
    return [...this.rows.values()]
      .filter((row) => row.accountId === accountId && !row.deletedAt)
      .filter((row) => !after || row.id > after)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .slice(0, CATALOG_BATCH)
      .map(({ id, name }) => ({ id, name }));
  }

  async create(
    accountId: string,
    data: EmailTemplateData,
  ): Promise<EmailTemplate> {
    return this.seed({ accountId, ...data });
  }

  async update(
    accountId: string,
    id: string,
    changes: EmailTemplateChanges,
  ): Promise<EmailTemplate | null> {
    const row = this.live(accountId, id);
    if (!row) return null;
    const defined = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    );
    Object.assign(row, defined, { updatedAt: this.tick() });
    return new EmailTemplate(row);
  }

  async softDelete(accountId: string, id: string): Promise<boolean> {
    const row = this.live(accountId, id);
    if (!row) return false;
    row.deletedAt = new Date();
    return true;
  }
}
