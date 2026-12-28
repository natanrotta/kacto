import type { AccountBrandingDTO } from "@pingo/shared-types";

export interface IBrandingRepository {
  find(accountId: string): Promise<AccountBrandingDTO | null>;
  save(accountId: string, branding: AccountBrandingDTO): Promise<void>;
}
