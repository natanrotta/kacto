import type {
  CalendarEventDTO,
  CalendarEventInput,
  CalendarPageDTO,
  CalendarListInput,
  CalendarAvailabilityInput,
  CalendarSettingsDTO,
  CalendarSettingsInput,
  CalendarMembersDTO,
  CalendarCheckDTO,
  CalendarCheckInput,
} from "@kacto/shared-types";
import type {
  MailIntent,
  SendMailInput,
} from "@shared/provider/mail-provider.interface";
export interface CalendarActor {
  accountId: string;
  userId: string | null;
  agentId?: string;
  admin: boolean;
  contacts: boolean;
  pipeline: boolean;
}
export type Invitation = {
  hash: string;
  emailHash: string;
  mail: SendMailInput;
  intent?: MailIntent;
};
export type MakeInvitation = (
  to: string,
  company: string,
  owner: string | null,
) => Invitation;
export interface CalendarRepository {
  list(
    actor: CalendarActor,
    input: CalendarListInput,
  ): Promise<CalendarPageDTO>;
  invitationRecipient(actor: CalendarActor, id: string): Promise<string>;
  get(actor: CalendarActor, id: string): Promise<CalendarEventDTO>;
  members(actor: CalendarActor, cursor?: string): Promise<CalendarMembersDTO>;
  settings(accountId: string, userId: string): Promise<CalendarSettingsDTO>;
  configure(
    accountId: string,
    scope: string,
    input: CalendarSettingsInput,
  ): Promise<void>;
  booked(
    actor: CalendarActor,
    input: CalendarAvailabilityInput,
  ): Promise<{ starts_at: Date; ends_at: Date }[]>;
  check(
    actor: CalendarActor,
    input: CalendarCheckInput,
  ): Promise<CalendarCheckDTO & { userName?: string | null }>;
  remove(actor: CalendarActor, id: string, version: number): Promise<void>;
  save(
    actor: CalendarActor,
    input: CalendarEventInput,
    id?: string,
    invite?: MakeInvitation,
  ): Promise<{
    event: CalendarEventDTO;
    contactBusy: boolean;
    invitation?: Invitation;
  }>;
  confirmInternal(hash: string): Promise<boolean>;
}
