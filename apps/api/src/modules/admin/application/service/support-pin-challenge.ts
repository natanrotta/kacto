import { createHmac, randomInt, randomUUID } from "node:crypto";
import { inject, injectable } from "tsyringe";
import type { SupportChallengeDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import {
  BadRequestError,
  ServiceUnavailableError,
  TooManyRequestsError,
} from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import type {
  AppConfig,
  ILoggerProvider,
  IMailProvider,
} from "@shared/provider";
import type { User } from "@modules/user/domain/entity/user.entity";
import type { IUserRepository } from "@modules/user/domain/repository/user-repository.interface";
import {
  SUPPORT_PIN_COOLDOWN,
  SUPPORT_PIN_MINUTES,
} from "../../constant/support-pin";
import type { ISupportPinRepository } from "../../domain/repository/support-pin-repository.interface";

const subjects = {
  "pt-BR": "Seu PIN de acesso ao Kacto Admin",
  en: "Your Kacto Admin access PIN",
  es: "Tu PIN de acceso a Kacto Admin",
};

/** The second factor of the admin panel: a PIN e-mailed to the support user. */
@injectable()
export class SupportPinChallenge {
  constructor(
    @inject(DI_TOKENS.UserRepository) private readonly users: IUserRepository,
    @inject(DI_TOKENS.SupportPinRepository)
    private readonly pins: ISupportPinRepository,
    @inject(DI_TOKENS.MailProvider) private readonly mail: IMailProvider,
    @inject(DI_TOKENS.AppConfig) private readonly config: AppConfig,
    @inject(DI_TOKENS.LoggerProvider) private readonly logger: ILoggerProvider,
  ) {}

  async send(user: User, previous?: string): Promise<SupportChallengeDTO> {
    const pin = String(randomInt(1_000_000)).padStart(6, "0");
    const challengeId = randomUUID();
    const stored = await this.pins.replace(
      {
        challengeId,
        userId: user.id,
        binding: this.binding(user),
        pinHash: this.digest("code", challengeId, pin),
      },
      previous,
    );
    if (!stored)
      throw new TooManyRequestsError(
        "Wait before requesting another code",
        undefined,
        ErrorCodes.AUTH_EMAIL_VERIFICATION_RATE_LIMITED,
      );
    const subject =
      subjects[user.language as keyof typeof subjects] ?? subjects["pt-BR"];
    const text = subject + " · " + pin;
    try {
      // Sent now, never queued: the PIN stays out of the job store and a
      // provider failure reaches the person who is waiting for it.
      await this.mail.send({
        to: user.email,
        subject,
        text,
        html: "<p>" + text + "</p>",
      });
    } catch (error) {
      // Neither the address nor the PIN: who waits, and why it did not leave.
      this.logger.error(
        { userId: user.id, err: error },
        "Support PIN e-mail failed",
      );
      // The person is told about the mail either way.
      try {
        await this.pins.discard(challengeId);
      } catch {
        // The PIN expires on its own.
      }
      throw new ServiceUnavailableError(
        "Unable to send the support PIN",
        undefined,
        ErrorCodes.MAIL_SEND_FAILED,
      );
    }
    return {
      challengeId,
      maskedEmail: user.email.replace(/^(.).*@/, "$1***@"),
      expiresInSeconds: SUPPORT_PIN_MINUTES * 60,
      resendAfterSeconds: SUPPORT_PIN_COOLDOWN,
    };
  }

  /** The support user a live challenge belongs to, still the same identity. */
  async findHolder(challengeId: string): Promise<User> {
    const challenge = await this.pins.find(challengeId);
    const user = challenge && (await this.users.findById(challenge.userId));
    if (
      !challenge ||
      !user ||
      !user.isSupport ||
      !user.isActive ||
      !user.googleId ||
      this.binding(user) !== challenge.binding
    )
      throw new BadRequestError(
        "Invalid or expired challenge",
        undefined,
        ErrorCodes.AUTH_EMAIL_VERIFICATION_PIN_EXPIRED,
      );
    return user;
  }

  consume(challengeId: string, pin: string): Promise<boolean> {
    return this.pins.consume(
      challengeId,
      this.digest("code", challengeId, pin),
    );
  }

  hasSameIdentity(a: User, b: User): boolean {
    return this.binding(a) === this.binding(b);
  }

  private digest(...parts: string[]): string {
    return createHmac("sha256", this.config.JWT_SECRET)
      .update(JSON.stringify(["support-pin", ...parts]))
      .digest("hex");
  }

  // A change of e-mail, Google link or token version kills the challenge.
  private binding(user: User): string {
    return this.digest(
      "identity",
      user.id,
      user.email,
      user.googleId ?? "",
      String(user.tokenVersion),
    );
  }
}
