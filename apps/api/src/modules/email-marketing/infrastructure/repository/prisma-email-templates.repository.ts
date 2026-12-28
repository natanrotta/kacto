import { injectable } from "tsyringe";
import type { EmailBodyDTO } from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { bulkClient } from "@core/database/transaction";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { email_template } from "@generated/prisma/client";
import { EmailTemplate } from "@modules/email-marketing/domain/entity/email-template.entity";
import type {
  EmailTemplateChanges,
  EmailTemplateData,
  IEmailTemplatesRepository,
} from "@modules/email-marketing/domain/repository/email-templates-repository.interface";

type TemplateRow = email_template & { _count?: { campaigns: number } };

const withCampaignCount = { _count: { select: { campaigns: true } } } as const;

/** The CHECK `email_template_body_chk` keeps the body of its format set. */
const bodyOfRow = ({ format, html, text }: TemplateRow): EmailBodyDTO =>
  format === "HTML"
    ? { format, html: html ?? "", text: null }
    : { format, html: null, text: text ?? "" };

@injectable()
export class PrismaEmailTemplatesRepository implements IEmailTemplatesRepository {
  private toEntity(row: TemplateRow, campaignCount?: number): EmailTemplate {
    return new EmailTemplate({
      id: row.id,
      accountId: row.account_id,
      name: row.name,
      subject: row.subject,
      ...bodyOfRow(row),
      campaignCount: campaignCount ?? row._count?.campaigns ?? 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  async list(accountId: string): Promise<EmailTemplate[]> {
    try {
      const rows = await prisma.email_template.findMany({
        where: { account_id: accountId, deleted_at: null },
        orderBy: [{ updated_at: "desc" }, { id: "desc" }],
        include: withCampaignCount,
      });
      return rows.map((row) => this.toEntity(row));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findById(accountId: string, id: string): Promise<EmailTemplate | null> {
    try {
      const row = await prisma.email_template.findFirst({
        where: { id, account_id: accountId, deleted_at: null },
        include: withCampaignCount,
      });
      return row ? this.toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async names(accountId: string): Promise<{ id: string; name: string }[]> {
    try {
      const rows = await bulkClient().email_template.findMany({
        where: { account_id: accountId, deleted_at: null },
        select: { id: true, name: true },
      });
      return rows;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async create(
    accountId: string,
    data: EmailTemplateData,
  ): Promise<EmailTemplate> {
    try {
      const row = await bulkClient().email_template.create({
        data: {
          account_id: accountId,
          name: data.name,
          subject: data.subject,
          format: data.format,
          html: data.html,
          text: data.text,
        },
      });
      return this.toEntity(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async update(
    accountId: string,
    id: string,
    changes: EmailTemplateChanges,
  ): Promise<EmailTemplate | null> {
    try {
      const rows = await prisma.email_template.updateManyAndReturn({
        where: { id, account_id: accountId, deleted_at: null },
        data: {
          name: changes.name,
          subject: changes.subject,
          html: changes.html,
          text: changes.text,
        },
      });
      const row = rows[0];
      if (!row) return null;
      const campaignCount = await prisma.email_campaign.count({
        where: { template_id: row.id, account_id: accountId },
      });
      return this.toEntity(row, campaignCount);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async softDelete(accountId: string, id: string): Promise<boolean> {
    try {
      const { count } = await prisma.email_template.updateMany({
        where: { id, account_id: accountId, deleted_at: null },
        data: { deleted_at: new Date() },
      });
      return count > 0;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
