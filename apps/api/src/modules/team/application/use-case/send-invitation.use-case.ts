import type { MailIntent } from "@shared/provider/mail-provider.interface";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { randomBytes } from "node:crypto";
import type { AppConfig, IMailProvider } from "@shared/provider";
import { emailLogoUrl } from "@shared/util/email/email-layout";
import { renderNoticeEmail } from "@shared/util/email/notice-email";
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
    const instructions =
      "Entre com este e-mail para revisar o convite em até 7 dias.";
    const { subject, html } = renderNoticeEmail({
      locale: "pt-BR",
      subject: "Convite para uma conta no Kacto CRM",
      brandTagline: "Kacto CRM",
      headline: "Você recebeu um convite",
      why: "Uma equipe convidou você para participar de uma conta no Kacto CRM.",
      highlight: "Kacto CRM",
      now: instructions,
      cta: "Revisar convite",
      url: url.href,
      logoUrl: emailLogoUrl(this.config.FRONTEND_URL),
      footer: "Se você não esperava este convite, pode ignorar este e-mail.",
    });
    const mail = {
      to: input.email,
      sender: "contato" as const,
      subject,
      html,
      text: instructions + " " + url.href,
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
