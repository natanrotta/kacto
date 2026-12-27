import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IKnowledgeRepository } from "../../domain/repository/knowledge-repository.interface";
import { EmbeddingService } from "../service/embedding.service";

/** Retrieval for external consumers. The settings sandbox stays local. */
@injectable()
export class RetrieveKnowledgeUseCase {
  constructor(
    @inject(DI_TOKENS.KnowledgeRepository)
    private readonly files: IKnowledgeRepository,
    @inject(DI_TOKENS.EmbeddingService)
    private readonly embeddings: EmbeddingService,
  ) {}

  async execute(accountId: string, query: string, semantic: boolean) {
    if (
      semantic &&
      this.embeddings.configured &&
      (await this.files.hasVectors(accountId, this.embeddings.model))
    ) {
      // Unavailable embeddings must not prevent local keyword retrieval.
      const vector = await this.embeddings
        .query(accountId, query)
        .catch(() => null);
      if (vector)
        return {
          mode: "hybrid",
          references: await this.files.hybrid(
            accountId,
            query,
            this.embeddings.model,
            vector,
          ),
        };
    }
    return {
      mode: "text",
      references: await this.files.search(accountId, query),
    };
  }
}
