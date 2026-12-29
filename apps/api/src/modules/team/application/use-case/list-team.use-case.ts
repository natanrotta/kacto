import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITeamRepository } from "../../domain/repository/team-repository.interface";
@injectable()
export class ListTeamUseCase {
  constructor(
    @inject(DI_TOKENS.TeamRepository)
    private readonly store: Pick<ITeamRepository, "list">,
  ) {}
  execute(...input: Parameters<ITeamRepository["list"]>) {
    return this.store.list(...input);
  }
}
