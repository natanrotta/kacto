import { pageHeaders } from "@/core/http/page";
import { httpClient } from "@/core/http/httpClient";
import type { TemplateRepository } from "@/modules/templates/domain/repositories/TemplateRepository";
import type {
  AccountTemplateCatalog,
  TemplateFilters,
  TemplateCatalog,
  TemplateSync,
} from "@/modules/templates/domain/entities/Template";
import type { SyncAccountTemplatesRequestDTO } from "@pingo/shared-types";

export class HttpTemplateRepository implements TemplateRepository {
  async list(
    deviceId: string,
    signal?: AbortSignal,
    query?: { cursor?: string; search?: string; id?: string },
  ) {
    const data = await httpClient.get<
      never,
      | TemplateCatalog
      | (import("@pingo/shared-types").CursorPage<
          TemplateCatalog["templates"][number]
        > & { sync: TemplateCatalog["sync"] })
    >(`/official/devices/${deviceId}/templates`, {
      signal,
      headers: pageHeaders,
      params: { ...query, approved: "true" },
    });
    if ("templates" in data) return data;
    return {
      templates: data.items,
      sync: data.sync,
      nextCursor: data.meta.nextCursor,
    };
  }

  async listForAccount(
    deviceId: string | null,
    signal?: AbortSignal,
    cursor?: string,
    filters?: TemplateFilters,
  ): Promise<AccountTemplateCatalog> {
    const data = await httpClient.get<
      never,
      | AccountTemplateCatalog
      | (import("@pingo/shared-types").CursorPage<
          AccountTemplateCatalog["templates"][number]
        > & {
          sync: TemplateSync | null;
          facets?: AccountTemplateCatalog["facets"];
        })
    >("/official/templates", {
      headers: pageHeaders,
      params: {
        ...filters,
        ...(deviceId && { deviceId }),
        ...(cursor && { cursor }),
      },
      signal,
    });
    if ("templates" in data) return data;
    return {
      templates: data.items,
      sync: data.sync,
      ...(data.facets && { facets: data.facets }),
      truncated: false,
      nextCursor: data.meta.nextCursor,
    };
  }

  syncAccount(deviceId: string | null): Promise<TemplateSync | null> {
    const body: SyncAccountTemplatesRequestDTO = deviceId ? { deviceId } : {};
    return httpClient.post<never, TemplateSync | null>(
      "/official/templates/sync",
      body,
    );
  }
}
