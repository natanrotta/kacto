import { randomUUID } from "node:crypto";
import { injectable, inject } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  IJobQueue,
  IContentCipher,
  IMailProvider,
  SendMailInput,
  ILoggerProvider,
} from "@shared/provider";
import type {
  DeferredMail,
  MailIntent,
} from "@shared/provider/mail-provider.interface";
import { ResendMailProvider } from "./resend-mail-provider";

export const MAIL_QUEUE = "transactional-mail";

export class MailPublisher implements DeferredMail {
  constructor(
    private readonly cipher: IContentCipher,
    private readonly queue: IJobQueue,
    private readonly logger: ILoggerProvider,
  ) {}
  prepare(
    input: SendMailInput,
    version?: number,
    challengeHash?: string,
  ): MailIntent {
    const id = randomUUID();
    const payload = this.cipher.seal(
      "mail:" + id,
      JSON.stringify({ input, version, challengeHash }),
    );
    return { id, payload };
  }
  async wake({ id }: MailIntent) {
    try {
      await this.queue.enqueue(MAIL_QUEUE, { id }, { key: id });
    } catch {
      this.logger.warn({ jobId: id }, "Mail intent pending recovery");
    }
  }
}

@injectable()
export class DeferredMailProvider implements IMailProvider {
  readonly deferred: MailPublisher;
  constructor(
    @inject(ResendMailProvider) private readonly sender: ResendMailProvider,
    @inject(DI_TOKENS.SecretCipher) cipher: IContentCipher,
    @inject(DI_TOKENS.JobQueue) queue: IJobQueue,
    @inject(DI_TOKENS.LoggerProvider) logger: ILoggerProvider,
  ) {
    this.deferred = new MailPublisher(cipher, queue, logger);
  }
  send(input: SendMailInput) {
    return this.sender.send(input);
  }
  submit(input: SendMailInput, key: string) {
    return this.sender.submit(input, key);
  }
}
