import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { IUserRepository } from "@modules/user/domain/repository/user-repository.interface";
import { PrismaUserRepository } from "@modules/user/infrastructure/repository/prisma-user-repository";

// Identity, login credentials and revocation state never enter a shared cache.
export function registerUserModule(container: DependencyContainer): void {
  container.registerSingleton<IUserRepository>(
    DI_TOKENS.UserRepository,
    PrismaUserRepository,
  );
}
