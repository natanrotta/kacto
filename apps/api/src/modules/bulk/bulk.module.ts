import type { BulkStore } from "./application/bulk-operations";
import { PrismaBulkStore } from "./infrastructure/repository/prisma-bulk-store";
import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IBulkDashboard } from "./domain/repository/bulk-repository.interface";
import { PrismaBulkDashboard } from "./infrastructure/repository/prisma-bulk-dashboard";
export function registerBulkModule(container: DependencyContainer) {
  container.registerSingleton<IBulkDashboard>(
    DI_TOKENS.BulkDashboard,
    PrismaBulkDashboard,
  );
  container.registerSingleton<BulkStore>(DI_TOKENS.BulkStore, PrismaBulkStore);
}
