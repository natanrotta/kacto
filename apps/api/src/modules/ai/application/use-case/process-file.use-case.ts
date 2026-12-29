import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  FileKey,
  IKnowledgeRepository,
  Original,
} from "../../domain/repository/knowledge-repository.interface";
import { chunkText } from "../../util/chunk-text";
import { EmbeddingService } from "../service/embedding.service";

@injectable()
export class ProcessFileUseCase {
  constructor(
    @inject(DI_TOKENS.KnowledgeRepository)
    private readonly files: IKnowledgeRepository,
    @inject(DI_TOKENS.DocumentTextProvider)
    private readonly reader: {
      extract(file: Original): Promise<string | null>;
    },
    @inject(DI_TOKENS.EmbeddingService)
    private readonly embeddings: EmbeddingService,
  ) {}

  async execute(key: FileKey) {
    const claim = await this.files.claim(key);
    if (!claim) return;
    if (claim.attempts > 3) return this.files.fail(claim, "embedding");
    const raw = await this.reader.extract(claim);
    // The isolated reader returns at most one character past the limit.
    // Check before trimming so truncated passages can never be published.
    if (raw && raw.length > 500000) return this.files.fail(claim, "tooLong");
    const text = raw?.replaceAll("\0", "").trim();
    if (!text) return this.files.fail(claim, "unreadable");
    const texts = chunkText(text);
    if (!this.embeddings.configured) {
      return this.files.publish(
        claim,
        texts.map((content) => ({ content, vector: null })),
        null,
      );
    }
    const result = await this.embeddings
      .embed(key.accountId, texts, () => this.files.renew(claim))
      .catch(() => undefined);
    if (result === undefined) return this.files.fail(claim, "embedding");
    if (result) await this.files.publish(claim, result.chunks, result.model);
  }
}
