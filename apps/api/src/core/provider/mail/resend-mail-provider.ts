import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { Resend } from "resend";
import {
  ILoggerProvider,
  IMailProvider,
  SendMailInput,
} from "@shared/provider";
import { env } from "@core/config";
import {
  InternalError,
  ServiceUnavailableError,
  ErrorCodes,
} from "@shared/error";

@injectable()
export class ResendMailProvider implements IMailProvider {
  private readonly client: Resend;
  private readonly useMillionSend = Boolean(env.MILLIONSEND_MAIL_API_KEY);

  constructor(
    @inject(DI_TOKENS.LoggerProvider)
    private readonly logger: ILoggerProvider,
  ) {
    // MillionSend implements the Resend API, including its idempotency header.
    if (env.MILLIONSEND_MAIL_API_KEY) {
      this.client = new Resend(env.MILLIONSEND_MAIL_API_KEY, {
        baseUrl: env.MILLIONSEND_API_URL.replace(/\/+$/, ""),
      });
      return;
    }
    if (!env.RESEND_API_KEY) {
      throw new InternalError(
        "Platform mail requires MILLIONSEND_MAIL_API_KEY or RESEND_API_KEY",
        undefined,
        ErrorCodes.INTERNAL_ERROR,
      );
    }
    this.client = new Resend(env.RESEND_API_KEY);
  }

  async send(input: SendMailInput): Promise<void> {
    await this.submit(input);
  }

  async submit(input: SendMailInput, idempotencyKey?: string): Promise<string> {
    const shouldRedirect =
      env.NODE_ENV !== "production" && Boolean(env.MAIL_DEV_REDIRECT_TO);
    const to = shouldRedirect ? env.MAIL_DEV_REDIRECT_TO! : input.to;
    const subject = shouldRedirect
      ? `[DEV → ${input.to}] ${input.subject}`
      : input.subject;

    if (shouldRedirect) {
      this.logger.warn(
        { operation: "mail-redirect" },
        "[ResendMailProvider] Dev redirect active — rerouting outgoing email",
      );
    }

    const from = this.useMillionSend
      ? input.sender === "contato"
        ? "Kacto CRM <contato@kacto.digital>"
        : "Kacto CRM <suporte@kacto.digital>"
      : env.MAIL_FROM;
    const { data, error } = await this.client.emails
      .send(
        {
          from,
          to,
          subject,
          html: input.html,
          text: input.text,
          ...(input.attachments && input.attachments.length > 0
            ? {
                attachments: input.attachments.map((att) => ({
                  filename: att.filename,
                  content: att.content,
                })),
              }
            : {}),
        },
        ...(idempotencyKey ? [{ idempotencyKey }] : []),
      )
      .catch(() => ({ data: null, error: true }));

    if (error || !data?.id) {
      // Recipient address and subject are PII-adjacent — log only opaque data.
      this.logger.error(
        { operation: "mail-send" },
        "[ResendMailProvider] Failed to send email",
      );
      const status =
        typeof error === "object" && error ? error.statusCode : null;
      const failure =
        status &&
        status >= 400 &&
        status < 500 &&
        ![408, 409, 425, 429].includes(status)
          ? "permanent"
          : status === 429
            ? "transient"
            : "uncertain";
      throw new ServiceUnavailableError(
        "Failed to send email",
        { failure },
        ErrorCodes.MAIL_SEND_FAILED,
      );
    }

    this.logger.info(
      { messageId: data.id },
      "[ResendMailProvider] Email accepted for delivery",
    );
    return data.id;
  }
}
