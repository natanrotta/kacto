import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { ServiceUnavailableError } from "@shared/error";
import type { ILlmProvider } from "@shared/provider/llm-provider.interface";
import type {
  IAiUsageRepository,
  EmbeddedChunk,
} from "../../domain/repository/knowledge-repository.interface";

@injectable()
export class EmbeddingService {
  constructor(
    @inject(DI_TOKENS.LlmProvider) private readonly provider: ILlmProvider,
    @inject(DI_TOKENS.AiUsageRepository)
    private readonly usage: IAiUsageRepository,
  ) {}

  get configured() {
    return this.provider.configured;
  }

  get model() {
    return this.provider.model;
  }

  async query(accountId: string, query: string) {
    const result = await this.embed(accountId, [query], async () => true);
    return result?.chunks[0]?.vector ?? null;
  }

  async embed(
    accountId: string,
    texts: string[],
    renew: () => Promise<boolean>,
  ) {
    const chunks: EmbeddedChunk[] = [];
    for (let offset = 0; offset < texts.length; offset += 32) {
      if (!(await renew())) return null;
      const batch = texts.slice(offset, offset + 32);
      const { vectors, tokens } = await this.provider.embed(batch);
      await this.usage.record(accountId, this.provider.model, tokens);
      if (vectors.length !== batch.length) throw new ServiceUnavailableError();
      batch.forEach((content, i) => {
        const vector = vectors[i];
        if (vector?.length !== 1536 || !vector.every(Number.isFinite))
          throw new ServiceUnavailableError();
        chunks.push({ content, vector });
      });
    }
    return { model: this.provider.model, chunks };
  }
}
