import { inject, injectable } from "tsyringe";
import type { SupportChallengeDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { SupportResendDTO } from "../dto/admin-auth.dto";
import { SupportPinChallenge } from "../service/support-pin-challenge";

@injectable()
export class ResendSupportPinUseCase {
  constructor(
    @inject(DI_TOKENS.SupportPinChallenge)
    private readonly challenges: SupportPinChallenge,
  ) {}

  async execute({
    challengeId,
  }: SupportResendDTO): Promise<SupportChallengeDTO> {
    return this.challenges.send(
      await this.challenges.findHolder(challengeId),
      challengeId,
    );
  }
}
