import { injectable } from "tsyringe";
import type { SiteLeadDTO } from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { ISiteLeadRepository } from "../../domain/repository/site-lead-repository.interface";

@injectable()
export class PrismaSiteLeadRepository implements ISiteLeadRepository {
  async addOnce(lead: Omit<SiteLeadDTO, "website">): Promise<void> {
    try {
      await prisma.site_lead.createMany({ data: [lead], skipDuplicates: true });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
