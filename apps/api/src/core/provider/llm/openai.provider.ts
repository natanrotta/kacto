import { injectable } from "tsyringe";
import { env } from "@core/config";
import { ServiceUnavailableError } from "@shared/error";
import type { ILlmProvider } from "@shared/provider/llm-provider.interface";

@injectable()
export class OpenAiProvider implements ILlmProvider {
  readonly model = "text-embedding-3-small";

  get configured() {
    return !!env.OPENAI_API_KEY;
  }

  async embed(texts: string[]) {
    const apiKey = env.OPENAI_API_KEY;
    if (!apiKey) throw new ServiceUnavailableError();
    try {
      const [{ embedMany }, { createOpenAI }] = await Promise.all([
        import("ai"),
        import("@ai-sdk/openai"),
      ]);
      const openai = createOpenAI({
        apiKey,
        baseURL: "https://api.openai.com/v1",
        fetch: (input, init) => fetch(input, { ...init, redirect: "error" }),
      });
      const { embeddings, usage } = await embedMany({
        model: openai.embeddingModel(this.model),
        values: texts,
        providerOptions: { openai: { dimensions: 1536 } },
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(15000),
      });
      return { vectors: embeddings, tokens: usage.tokens };
    } catch {
      // SDK exceptions may include request bodies or upstream messages.
      throw new ServiceUnavailableError();
    }
  }
}
