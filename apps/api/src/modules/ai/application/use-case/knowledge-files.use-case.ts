import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { NotFoundError } from "@shared/error";
import type { IJobQueue, ILoggerProvider } from "@shared/provider";
import type {
  FileKey,
  IKnowledgeRepository,
  Original,
} from "../../domain/repository/knowledge-repository.interface";
import { validateFile } from "../../util/validate-file";

export const KNOWLEDGE_QUEUE = "knowledge-process";

@injectable()
export class KnowledgeFilesUseCase {
  constructor(
    @inject(DI_TOKENS.KnowledgeRepository)
    private readonly files: IKnowledgeRepository,
    @inject(DI_TOKENS.JobQueue) private readonly jobs: IJobQueue,
    @inject(DI_TOKENS.LoggerProvider) private readonly logger: ILoggerProvider,
  ) {}

  list(accountId: string, page: number, search?: string, limit?: number) {
    return this.files.list(accountId, page, search, limit);
  }

  async search(accountId: string, query: string) {
    return { references: await this.files.search(accountId, query) };
  }

  async download(key: FileKey) {
    const file = await this.files.read(key);
    if (!file) throw new NotFoundError();
    return file;
  }

  async save(
    accountId: string,
    file: Original & { mime: string },
    id?: string,
  ) {
    await validateFile(file);
    const saved = await this.files.save(accountId, file, id);
    if (!saved) throw new NotFoundError();
    if (saved.status === "pending")
      await this.enqueue({ accountId, id: saved.id });
    return saved;
  }

  async remove(key: FileKey) {
    if (!(await this.files.remove(key))) throw new NotFoundError();
  }

  async retry(key: FileKey) {
    if (!(await this.files.retry(key))) throw new NotFoundError();
    await this.enqueue(key);
  }

  async recover() {
    for (const key of await this.files.pendingInternal())
      await this.enqueue(key);
  }

  private async enqueue(key: FileKey) {
    try {
      await this.jobs.enqueue(KNOWLEDGE_QUEUE, key, { key: key.id });
    } catch {
      // The file is already durable. The scheduled sweep asks for it again.
      this.logger.warn({ fileId: key.id }, "knowledge processing deferred");
    }
  }
}
