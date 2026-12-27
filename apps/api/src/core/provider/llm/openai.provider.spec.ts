import { OpenAiProvider } from "./openai.provider";
import { ServiceUnavailableError } from "@shared/error";

const env = vi.hoisted(() => ({
  OPENAI_API_KEY: undefined as string | undefined,
}));
vi.mock("@core/config", () => ({ env }));
afterEach(() => {
  vi.unstubAllGlobals();
  env.OPENAI_API_KEY = undefined;
});

it("uses only the server credential for the Vercel SDK embeddings endpoint", async () => {
  env.OPENAI_API_KEY = "fixture-key";
  const request = vi.fn(
    async (_input: string | URL | Request, _init: RequestInit) =>
      Response.json({
        object: "list",
        data: [{ object: "embedding", index: 0, embedding: [0.1, 0.2] }],
        usage: { prompt_tokens: 2, total_tokens: 2 },
      }),
  );
  vi.stubGlobal("fetch", request);
  const provider = new OpenAiProvider();
  expect(await provider.embed(["question"])).toEqual({
    vectors: [[0.1, 0.2]],
    tokens: 2,
  });
  expect(request).toHaveBeenCalledOnce();
  const [url, init] = request.mock.calls[0]!;
  expect(String(url)).toBe("https://api.openai.com/v1/embeddings");
  expect(new Headers(init.headers).get("authorization")).toBe(
    "Bearer fixture-key",
  );
  expect(JSON.parse(String(init.body))).toMatchObject({
    model: provider.model,
    input: ["question"],
    dimensions: 1536,
  });
});

it("never calls a model without the server key and sanitizes provider errors", async () => {
  const request = vi
    .fn()
    .mockResolvedValue(
      Response.json(
        { error: { message: "private material" } },
        { status: 401 },
      ),
    );
  vi.stubGlobal("fetch", request);
  const provider = new OpenAiProvider();
  expect(provider.configured).toBe(false);
  await expect(provider.embed(["question"])).rejects.toThrow(
    ServiceUnavailableError,
  );
  expect(request).not.toHaveBeenCalled();
  env.OPENAI_API_KEY = "invalid-fixture";
  await expect(provider.embed(["question"])).rejects.toMatchObject({
    message: "Service unavailable",
  });
  expect(request).toHaveBeenCalledOnce();
});
