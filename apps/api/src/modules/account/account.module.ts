import { PrismaTrashRepository } from "./infrastructure/repository/prisma-trash.repository";
import type { ITrashRepository } from "./domain/repository/trash-repository.interface";
import type { IHomeRepository } from "./domain/repository/home-repository.interface";
import { PrismaHomeRepository } from "./infrastructure/repository/prisma-home.repository";
import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { IApiTokenRepository } from "@modules/account/domain/repository/api-token-repository.interface";
import { PrismaApiTokenRepository } from "@modules/account/infrastructure/repository/prisma-api-token.repository";

/**
 * DI wiring for the account domain (tenancy + public-API credential).
 * Registers the api-token repository; the use cases are `@injectable()` and
 * resolved on demand.
 */
export function registerAccountModule(container: DependencyContainer): void {
  container.registerSingleton<ITrashRepository>(
    DI_TOKENS.TrashRepository,
    PrismaTrashRepository,
  );
  container.registerSingleton<IHomeRepository>(
    DI_TOKENS.HomeRepository,
    PrismaHomeRepository,
  );
  container.registerSingleton<IApiTokenRepository>(
    DI_TOKENS.ApiTokenRepository,
    PrismaApiTokenRepository,
  );
}
