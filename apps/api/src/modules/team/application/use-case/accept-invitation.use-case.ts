import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITeamRepository } from "../../domain/repository/team-repository.interface";
@injectable()
export class AcceptInvitationUseCase {
  constructor(
    @inject(DI_TOKENS.TeamRepository)
    private readonly store: Pick<ITeamRepository, "accept">,
  ) {}
  execute(...input: Parameters<ITeamRepository["accept"]>) {
    return this.store.accept(...input);
  }
}
