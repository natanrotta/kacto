import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IPlatformRepository } from "./domain/repository/platform-repository.interface";
import { PlatformRepository } from "./infrastructure/repository/platform-repository";
export function registerPlatformModule(container: DependencyContainer) {
  container.registerSingleton<IPlatformRepository>(
    DI_TOKENS.PlatformRepository,
    PlatformRepository,
  );
}
