import { injectable } from "tsyringe";
import type { SiteLeadDTO, SiteLeadSource } from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { likeLiteral } from "@shared/util/search-terms";
import type {
  ISiteLeadRepository,
  SiteLeadList,
  SiteLeadListQuery,
} from "../../domain/repository/site-lead-repository.interface";

@injectable()
export class PrismaSiteLeadRepository implements ISiteLeadRepository {
  async addOnce(lead: Omit<SiteLeadDTO, "website">): Promise<void> {
    try {
      await prisma.site_lead.createMany({ data: [lead], skipDuplicates: true });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async list({
    page,
    limit,
    search,
  }: SiteLeadListQuery): Promise<SiteLeadList> {
    const term = search
      ? { contains: likeLiteral(search), mode: "insensitive" as const }
      : null;
    const where = term
      ? { OR: [{ name: term }, { email: term }, { phone: term }] }
      : {};
    try {
      const [rows, total] = await prisma.$transaction([
        prisma.site_lead.findMany({
          where,
          orderBy: [{ created_at: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.site_lead.count({ where }),
      ]);
      return {
        data: rows.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          phone: row.phone,
          source: row.source as SiteLeadSource,
          utm: (row.utm as Record<string, string> | null) ?? null,
          createdAt: row.created_at.toISOString(),
        })),
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
