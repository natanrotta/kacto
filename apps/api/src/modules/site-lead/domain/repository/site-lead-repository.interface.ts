import type { SiteLeadDTO } from "@kacto/shared-types";

export interface ISiteLeadRepository {
  /** A repeat submission must never overwrite an existing person's details. */
  addOnce(lead: Omit<SiteLeadDTO, "website">): Promise<void>;
}
