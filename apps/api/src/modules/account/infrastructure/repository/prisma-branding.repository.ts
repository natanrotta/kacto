import { injectable } from "tsyringe";
import { ACCOUNT_THEMES, type AccountBrandingDTO } from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { IBrandingRepository } from "@modules/account/domain/repository/branding-repository.interface";

@injectable()
export class PrismaBrandingRepository implements IBrandingRepository {
  async find(accountId: string): Promise<AccountBrandingDTO | null> {
    try {
      const row = await prisma.account_branding.findFirst({
        where: { account_id: accountId, account: { deleted_at: null } },
      });
      return (
        row && {
          displayName: row.display_name,
          theme:
            ACCOUNT_THEMES.find((theme) => theme === row.theme) ?? "default",
          logo: row.logo,
        }
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async save(accountId: string, branding: AccountBrandingDTO): Promise<void> {
    const data = {
      display_name: branding.displayName,
      theme: branding.theme,
      logo: branding.logo,
    };
    try {
      await prisma.account.update({
        where: { id: accountId, deleted_at: null },
        data: { branding: { upsert: { create: data, update: data } } },
        select: { id: true },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
