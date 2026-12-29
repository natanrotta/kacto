import { httpClient } from "@/core/http/httpClient";
import type { CursorCollection } from "@kacto/shared-types";
import type { CampaignOption } from "@/modules/contacts/domain/entities/Contact";

export type CampaignCursor = { at: string; id: string };
export const filterOptions = {
  tags(ids: string[], signal: AbortSignal) {
    return httpClient.get<never, { id: string }[]>("/tags/selected", {
      params: { ids: ids.join(",") },
      signal,
    });
  },
  campaigns(
    input:
      | { ids: string[] }
      | { search?: string; cursor?: CampaignCursor; limit: number },
    signal: AbortSignal,
  ) {
    return httpClient.post<
      unknown,
      CursorCollection<CampaignOption, CampaignCursor>
    >("/email-marketing/campaigns/options", input, { signal });
  },
};
