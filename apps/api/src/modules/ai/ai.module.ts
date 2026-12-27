import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { EmbeddingService } from "./application/service/embedding.service";
import { DocumentTextProvider } from "./infrastructure/provider/document-text.provider";
import {
  PrismaKnowledgeRepository,
  PrismaAiUsageRepository,
} from "./infrastructure/repository/prisma-knowledge.repository";

export function registerAiModule(container: DependencyContainer) {
  container.registerSingleton(
    DI_TOKENS.KnowledgeRepository,
    PrismaKnowledgeRepository,
  );
  container.registerSingleton(
    DI_TOKENS.AiUsageRepository,
    PrismaAiUsageRepository,
  );
  container.registerSingleton(
    DI_TOKENS.DocumentTextProvider,
    DocumentTextProvider,
  );
  container.registerSingleton(DI_TOKENS.EmbeddingService, EmbeddingService);
}
