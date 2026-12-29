import type { MailIntent } from "@shared/provider/mail-provider.interface";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { randomBytes } from "node:crypto";
import type { AppConfig, IMailProvider } from "@shared/provider";
import type { Actor, Invite } from "../../domain/invitation";
@injectable()
export class SendInvitationUseCase {
  constructor(
    @inject(DI_TOKENS.TeamRepository)
    private readonly store: {
      deliveryFailed(token: string): Promise<void>;
      invite(
        actor: Actor,
        input: Invite,
        token: string,
        intent?: MailIntent,
      ): Promise<void>;
    },
    @inject(DI_TOKENS.MailProvider) private readonly mail: IMailProvider,
    @inject(DI_TOKENS.AppConfig) private readonly config: AppConfig,
  ) {}
  async execute(actor: Actor, input: Invite) {
    const token = randomBytes(32).toString("base64url");
    const url = new URL(this.config.FRONTEND_URL);
    url.hash = "invite=" + token;
    const subject = "Convite para uma conta no Kacto CRM";
    const text = "Entre com este e-mail para revisar o convite em até 7 dias.";
    const mail = {
      to: input.email,
      subject,
      text: text + " " + url.href,
      html: "<p>" + text + '</p><a href="' + url.href + '">Revisar convite</a>',
    };
    const intent = this.mail.deferred?.prepare(mail);
    await this.store.invite(actor, input, token, intent);
    if (intent) return this.mail.deferred!.wake(intent);
    try {
      await this.mail.send(mail);
    } catch (error) {
      await this.store.deliveryFailed(token);
      throw error;
    }
  }
}
