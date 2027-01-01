import { inject, injectable } from "tsyringe";
import type { SupportChallengeDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { ForbiddenError, UnauthorizedError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import type { GoogleIdentity } from "@modules/auth/domain/provider/google-identity.interface";
import type { IUserRepository } from "@modules/user/domain/repository/user-repository.interface";
import type { AdminGoogleSignInDTO } from "../dto/admin-auth.dto";
import { SupportPinChallenge } from "../service/support-pin-challenge";

/** Step one of the admin sign-in: a Google account, then the e-mailed PIN. */
@injectable()
export class AdminGoogleSignInUseCase {
  constructor(
    @inject(DI_TOKENS.UserRepository) private readonly users: IUserRepository,
    @inject(DI_TOKENS.AdminGoogleIdentity)
    private readonly google: GoogleIdentity,
    @inject(DI_TOKENS.SupportPinChallenge)
    private readonly challenges: SupportPinChallenge,
  ) {}

  async execute(data: AdminGoogleSignInDTO): Promise<SupportChallengeDTO> {
    const payload = await this.google
      .verify(data.credential)
      .catch(() => undefined);
    if (!payload?.sub || !payload.email || payload.email_verified !== true)
      throw new UnauthorizedError(
        "Invalid Google credential",
        undefined,
        ErrorCodes.AUTH_GOOGLE_TOKEN_INVALID,
      );

    // Looked up by the Google subject only, never by e-mail, and never
    // provisioned. One answer for every miss, so it does not say whether the
    // person exists.
    const user = await this.users.findByGoogleId(payload.sub);
    if (
      !user ||
      !user.isSupport ||
      !user.isActive ||
      user.googleId !== payload.sub
    )
      throw new ForbiddenError(
        "Support access required",
        undefined,
        ErrorCodes.AUTH_INSUFFICIENT_ROLE,
      );
    return this.challenges.send(user);
  }
}
