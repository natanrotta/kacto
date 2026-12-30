import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { AvatarTarget } from "@modules/conversations/domain/provider/channel.interface";
import { InstagramApiService } from "@modules/instagram/application/service/instagram-api.service";
import type {
  IInstagramGraphApi,
  InstagramDownload,
  InstagramProfile,
} from "@modules/instagram/domain/provider/instagram-graph-api.interface";
import type { IInstagramAccountsRepository } from "@modules/instagram/domain/repository/instagram-accounts-repository.interface";
import type { IInstagramInboxRepository } from "@modules/instagram/domain/repository/instagram-inbox-repository.interface";
import { InstagramApiError } from "@modules/instagram/domain/value-object/instagram-error";
import { AppError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

/** What Meta answers about a person who has no photo to show: not found, or
 *  not reachable by this account. */
const NO_PHOTO = new Set(["invalid_request", "recipient_unavailable"]);

/**
 * The profile photo of a person who wrote in the Direct, read from Meta's
 * profile API and downloaded from its CDN. Meta's URL expires, so the
 * `media-store` job (`media.job.ts`) copies the file to the storage. Null, which clears
 * the photo, only when there is none to show: no person (a chat of comments
 * only), no photo, Meta refusing that person, or a file the CDN refuses (4xx:
 * expired) or that is too large. Anything that may work later (a limit, Meta
 * down, the token, which also marks the device) is raised: the photo kept so
 * far stays, and the `media-store` job looks again after a week.
 *
 * The same answer has the name and the username, which the person may have
 * changed since their first message: they are saved along.
 */
@injectable()
export class FetchInstagramAvatarUseCase {
  constructor(
    @inject(DI_TOKENS.InstagramAccountsRepository)
    private readonly accounts: IInstagramAccountsRepository,
    @inject(DI_TOKENS.InstagramApiService)
    private readonly instagram: InstagramApiService,
    @inject(DI_TOKENS.InstagramGraphApi)
    private readonly graph: IInstagramGraphApi,
    @inject(DI_TOKENS.InstagramInboxRepository)
    private readonly inbox: IInstagramInboxRepository,
    @inject(DI_TOKENS.LoggerProvider)
    private readonly logger: ILoggerProvider,
  ) {}

  /** System-triggered: the target comes from the chat's row. */
  async execute({
    deviceId,
    chatId,
    igsid,
  }: Pick<
    AvatarTarget,
    "deviceId" | "chatId" | "igsid"
  >): Promise<InstagramDownload | null> {
    if (igsid === null) return null;
    const credentials = await this.accounts.findCredentialsInternal(deviceId);
    // The device went away: so does the chat.
    if (!credentials) return null;
    let profile: InstagramProfile;
    try {
      profile = await this.instagram.call(credentials, (access) =>
        this.graph.profile(access, igsid),
      );
    } catch (error) {
      if (error instanceof InstagramApiError && NO_PHOTO.has(error.reason)) {
        return null;
      }
      throw error;
    }
    await this.saveProfile(deviceId, chatId, profile);
    const { pictureUrl } = profile;
    if (pictureUrl === null) return null;
    try {
      return await this.graph.download(pictureUrl);
    } catch (error) {
      // A 5xx or a 429 of the CDN is `InstagramUnreachableError`, raised.
      if (
        error instanceof InstagramApiError ||
        (error instanceof AppError && error.code === ErrorCodes.MEDIA_TOO_LARGE)
      ) {
        return null;
      }
      throw error;
    }
  }

  /** The photo does not wait for it to work: the next look tries again. */
  private async saveProfile(
    deviceId: string,
    chatId: string,
    { name, username }: InstagramProfile,
  ): Promise<void> {
    if (name === null && username === null) return;
    try {
      await this.inbox.saveProfile(deviceId, chatId, { name, username });
    } catch (error) {
      this.logger.warn(
        { deviceId, error: error instanceof Error ? error.name : "unknown" },
        "could not save the profile of an Instagram user",
      );
    }
  }
}
