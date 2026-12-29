import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITeamRepository } from "../../domain/repository/team-repository.interface";
@injectable()
export class PreviewInvitationUseCase {
  constructor(
    @inject(DI_TOKENS.TeamRepository)
    private readonly store: Pick<ITeamRepository, "preview">,
  ) {}
  execute(...input: Parameters<ITeamRepository["preview"]>) {
    return this.store.preview(...input);
  }
}
