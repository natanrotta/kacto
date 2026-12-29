import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITeamRepository } from "../../domain/repository/team-repository.interface";
@injectable()
export class RevokeInvitationUseCase {
  constructor(
    @inject(DI_TOKENS.TeamRepository)
    private readonly store: Pick<ITeamRepository, "revoke">,
  ) {}
  execute(...input: Parameters<ITeamRepository["revoke"]>) {
    return this.store.revoke(...input);
  }
}
