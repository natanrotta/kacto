import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { BadRequestError, UnauthorizedError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import type { IJwtProvider, ILoggerProvider } from "@shared/provider";
import type { IUserRepository } from "@modules/user/domain/repository/user-repository.interface";
import type { SupportVerifyDTO } from "../dto/admin-auth.dto";
import {
  issueAdminSession,
  type IssuedAdminSession,
} from "../service/admin-session";
import { SupportPinChallenge } from "../service/support-pin-challenge";

/** Step two of the admin sign-in: the PIN opens a one-hour session. */
@injectable()
export class VerifySupportPinUseCase {
  constructor(
    @inject(DI_TOKENS.UserRepository) private readonly users: IUserRepository,
    @inject(DI_TOKENS.JwtProvider) private readonly jwt: IJwtProvider,
    @inject(DI_TOKENS.SupportPinChallenge)
    private readonly challenges: SupportPinChallenge,
    @inject(DI_TOKENS.LoggerProvider) private readonly logger: ILoggerProvider,
  ) {}

  async execute({
    challengeId,
    pin,
  }: SupportVerifyDTO): Promise<IssuedAdminSession> {
    const user = await this.challenges.findHolder(challengeId);
    if (!(await this.challenges.consume(challengeId, pin))) {
      this.logger.warn({ userId: user.id }, "Support PIN refused");
      throw new BadRequestError(
        "Invalid code",
        undefined,
        ErrorCodes.AUTH_EMAIL_VERIFICATION_PIN_INVALID,
      );
    }
    // A revocation can land while the guess waits on the PIN row.
    const latest = await this.users.findById(user.id);
    if (
      !latest?.googleId ||
      !latest.isActive ||
      !latest.isSupport ||
      !this.challenges.hasSameIdentity(latest, user)
    )
      throw new UnauthorizedError(
        "Support identity changed",
        undefined,
        ErrorCodes.AUTH_TOKEN_REVOKED,
      );
    this.logger.info({ userId: latest.id }, "Support admin signed in");
    return issueAdminSession(this.jwt, latest, latest.googleId);
  }
}
