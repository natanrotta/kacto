import type {
  ApplyModelInput,
  MarketplaceApplication,
  MarketplaceModel,
  MarketplaceModelDetail,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";

export interface MarketplaceRepository {
  /** The models of the kinds the user can create. */
  list(signal?: AbortSignal): Promise<{ models: MarketplaceModel[] }>;
  /** One model, and what applying it would do now. */
  get(key: string, signal?: AbortSignal): Promise<MarketplaceModelDetail>;
  apply(key: string, input: ApplyModelInput): Promise<MarketplaceApplication>;
  uninstall(key: string): Promise<void>;
}
