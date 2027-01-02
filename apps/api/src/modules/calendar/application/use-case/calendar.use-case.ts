import { inject, injectable } from "tsyringe";
import type {
  CalendarAvailabilityInput,
  CalendarCheckInput,
  CalendarEventInput,
  CalendarListInput,
  CalendarSavedDTO,
  CalendarSettingsInput,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import {
  ErrorCodes,
  ForbiddenError,
  GoneError,
  BadRequestError,
} from "@shared/error";
import type { AppConfig, IMailProvider } from "@shared/provider";
import { freeSlots } from "../../domain/calendar";
import type {
  CalendarActor,
  CalendarRepository,
} from "../../domain/repository/calendar-repository.interface";
import { prepareInvitation, digest } from "../service/calendar-invite";

function target(
  actor: CalendarActor,
  userId: string | null,
  contactId?: string | null,
  dealId?: string | null,
) {
  if (userId && userId !== actor.userId && !actor.admin && !actor.agentId)
    throw new ForbiddenError();
  if ((contactId && !actor.contacts) || (dealId && !actor.pipeline))
    throw new ForbiddenError();
}
@injectable()
export class CalendarUseCase {
  constructor(
    @inject(DI_TOKENS.CalendarRepository)
    private readonly repo: CalendarRepository,
    @inject(DI_TOKENS.MailProvider) private readonly mail: IMailProvider,
    @inject(DI_TOKENS.AppConfig) private readonly config: AppConfig,
  ) {}
  list(actor: CalendarActor, input: CalendarListInput) {
    target(actor, null, input.contactId);
    if ("from" in input) {
      if (input.team && !actor.admin && !actor.agentId)
        throw new ForbiddenError();
      input.userIds?.forEach((id) => target(actor, id));
    }
    return this.repo.list(actor, input);
  }
  async recipient(actor: CalendarActor, id: string) {
    if (!actor.agentId || !actor.contacts) throw new ForbiddenError();
    const email = await this.repo.invitationRecipient(actor, id);
    return { email, fingerprint: digest(email) };
  }
  get(actor: CalendarActor, id: string) {
    return this.repo.get(actor, id);
  }
  members(actor: CalendarActor, cursor?: string) {
    return this.repo.members(actor, cursor);
  }
  settings(actor: CalendarActor) {
    if (!actor.userId) throw new ForbiddenError();
    return this.repo.settings(actor.accountId, actor.userId);
  }
  async configure(actor: CalendarActor, input: CalendarSettingsInput) {
    if (!actor.userId || (input.scope === "account" && !actor.admin))
      throw new ForbiddenError();
    await this.repo.configure(
      actor.accountId,
      input.scope === "account" ? "account" : actor.userId,
      input,
    );
    return this.settings(actor);
  }
  async availability(actor: CalendarActor, input: CalendarAvailabilityInput) {
    target(actor, input.userId);
    const [booked, settings] = await Promise.all([
      this.repo.booked(actor, input),
      this.repo.settings(actor.accountId, input.userId),
    ]);
    const hours = settings.personal ?? settings.account;
    return freeSlots(
      input.day,
      input.duration ?? hours.duration,
      hours,
      booked,
      new Date(),
    );
  }
  check(actor: CalendarActor, input: CalendarCheckInput) {
    target(actor, input.userId, input.contactId);
    return this.repo.check(actor, input);
  }
  async remove(actor: CalendarActor, id: string, version: number) {
    if (!actor.userId || actor.agentId) throw new ForbiddenError();
    await this.repo.remove(actor, id, version);
    return { id };
  }
  async save(
    actor: CalendarActor,
    input: CalendarEventInput,
    id?: string,
    language = "pt-BR",
    recipient?: string,
  ): Promise<CalendarSavedDTO> {
    target(actor, input.userId, input.contactId, input.dealId);
    if (!!id !== !!input.version) throw new BadRequestError();
    const prepare = input.invite
      ? prepareInvitation(
          input,
          this.config.FRONTEND_URL,
          this.mail,
          language,
          recipient,
        )
      : undefined;
    const { event, invitation, contactBusy } = await this.repo.save(
      actor,
      input,
      id,
      prepare,
    );
    if (!invitation) return { event, contactBusy, invitation: "none" };
    if (invitation.intent) await this.mail.deferred!.wake(invitation.intent);
    else
      try {
        await this.mail.send(invitation.mail);
      } catch {
        return { event, contactBusy, invitation: "failed" };
      }
    return { event, contactBusy, invitation: "queued" };
  }
  async confirm(token: string) {
    if (!(await this.repo.confirmInternal(digest(token))))
      throw new GoneError(
        "Invalid invitation",
        undefined,
        ErrorCodes.CALENDAR_INVITE_INVALID,
      );
    return { confirmed: true };
  }
}
