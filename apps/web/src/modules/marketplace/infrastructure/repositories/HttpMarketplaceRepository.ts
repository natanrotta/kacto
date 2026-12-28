import { httpClient } from "@/core/http/httpClient";
import type {
  ApplyModelInput,
  MarketplaceApplication,
  MarketplaceModel,
  MarketplaceModelDetail,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import type { MarketplaceRepository } from "@/modules/marketplace/domain/repositories/MarketplaceRepository";

export class HttpMarketplaceRepository implements MarketplaceRepository {
  list(signal?: AbortSignal): Promise<{ models: MarketplaceModel[] }> {
    return httpClient.get<never, { models: MarketplaceModel[] }>(
      "/marketplace/models",
      {
        signal,
      },
    );
  }

  get(key: string, signal?: AbortSignal): Promise<MarketplaceModelDetail> {
    return httpClient.get<never, MarketplaceModelDetail>(
      `/marketplace/models/${encodeURIComponent(key)}`,
      { signal },
    );
  }

  apply(key: string, input: ApplyModelInput): Promise<MarketplaceApplication> {
    return httpClient.post<ApplyModelInput, MarketplaceApplication>(
      `/marketplace/models/${encodeURIComponent(key)}/apply`,
      input,
    );
  }

  uninstall(key: string): Promise<void> {
    return httpClient.delete<never, void>(
      `/marketplace/models/${encodeURIComponent(key)}/installation`,
    );
  }
}
