import type { HomeOverviewDTO } from "@pingo/shared-types";
import { httpClient } from "@/core/http/httpClient";

export const home = {
  overview: (account: string, timeZone: string, signal: AbortSignal) =>
    httpClient.get<never, HomeOverviewDTO>("/account/home", {
      headers: { "X-Account-Id": account },
      params: { timeZone },
      signal,
    }),
};
