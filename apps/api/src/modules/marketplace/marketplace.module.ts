import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IMarketplaceApplicationsRepository } from "./domain/repository/marketplace-applications-repository.interface";
import { PrismaMarketplaceApplicationsRepository } from "./infrastructure/repository/prisma-marketplace-applications.repository";

/** The catalog is code (`constant/`); only what each account applied is kept. */
export function registerMarketplaceModule(
  container: DependencyContainer,
): void {
  container.registerSingleton<IMarketplaceApplicationsRepository>(
    DI_TOKENS.MarketplaceApplicationsRepository,
    PrismaMarketplaceApplicationsRepository,
  );
}
