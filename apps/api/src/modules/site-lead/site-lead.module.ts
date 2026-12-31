import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ISiteLeadRepository } from "./domain/repository/site-lead-repository.interface";
import { PrismaSiteLeadRepository } from "./infrastructure/repository/prisma-site-lead.repository";

export function registerSiteLeadModule(container: DependencyContainer): void {
  container.registerSingleton<ISiteLeadRepository>(
    DI_TOKENS.SiteLeadRepository,
    PrismaSiteLeadRepository,
  );
}
