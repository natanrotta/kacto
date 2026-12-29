import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITeamRepository } from "./domain/repository/team-repository.interface";
import { TeamRepository } from "./infrastructure/repository/team-repository";
export function registerTeamModule(container: DependencyContainer) {
  container.registerSingleton<ITeamRepository>(
    DI_TOKENS.TeamRepository,
    TeamRepository,
  );
}
