import type { AdminSiteLeadDTO, SiteLeadDTO } from "@kacto/shared-types";

export interface SiteLeadListQuery {
  page: number;
  limit: number;
  search?: string;
}

export interface SiteLeadList {
  data: AdminSiteLeadDTO[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface ISiteLeadRepository {
  /** A repeat submission must never overwrite an existing person's details. */
  addOnce(lead: Omit<SiteLeadDTO, "website">): Promise<void>;
  /** The waitlist, newest first, for the admin panel only: it belongs to no
   *  account, so a dashboard session must never reach it. */
  list(query: SiteLeadListQuery): Promise<SiteLeadList>;
}
