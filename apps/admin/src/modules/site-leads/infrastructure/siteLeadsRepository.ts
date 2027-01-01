import type {
  AdminSiteLeadPage,
  AdminSiteLeadSearchDTO,
} from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";

export const siteLeadsRepository = {
  /** A POST: the search is a name, an e-mail or a phone, kept out of the URL. */
  search: (
    query: AdminSiteLeadSearchDTO,
    signal?: AbortSignal,
  ): Promise<AdminSiteLeadPage> =>
    httpClient.post("/admin/site-leads/search", query, { signal }),
};
