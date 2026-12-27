import OpenAI from "openai";
import { injectable } from "tsyringe";
import { env } from "@core/config";
import { ServiceUnavailableError } from "@shared/error";
import type { ILlmProvider } from "@shared/provider/llm-provider.interface";

@injectable()
export class OpenAiProvider implements ILlmProvider {
  readonly model = "text-embedding-3-small";
  private readonly client = env.OPENAI_API_KEY
    ? new OpenAI({ apiKey: env.OPENAI_API_KEY, maxRetries: 1, timeout: 15000 })
    : null;

  get configured() {
    return !!this.client;
  }

  async embed(texts: string[]) {
    if (!this.client) throw new ServiceUnavailableError();
    const result = await this.client.embeddings.create({
      model: this.model,
      input: texts,
      dimensions: 1536,
    });
    return {
      vectors: result.data
        .sort((a, b) => a.index - b.index)
        .map((item) => item.embedding),
      tokens: result.usage.prompt_tokens,
    };
  }
}
