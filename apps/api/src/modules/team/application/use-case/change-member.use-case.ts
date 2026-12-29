import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITeamRepository } from "../../domain/repository/team-repository.interface";
@injectable()
export class ChangeMemberUseCase {
  constructor(
    @inject(DI_TOKENS.TeamRepository)
    private readonly store: Pick<ITeamRepository, "change">,
  ) {}
  execute(...input: Parameters<ITeamRepository["change"]>) {
    return this.store.change(...input);
  }
}
