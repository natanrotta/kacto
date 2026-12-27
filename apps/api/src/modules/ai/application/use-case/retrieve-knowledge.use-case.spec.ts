import { mockFiles } from "../../test/files";
import { EmbeddingService } from "../service/embedding.service";
import { RetrieveKnowledgeUseCase } from "./retrieve-knowledge.use-case";

function setup() {
  const files = mockFiles();
  files.search.mockResolvedValue([]);
  files.hasVectors.mockResolvedValue(true);
  const vector = Array<number>(1536).fill(0.1);
  const provider = {
    configured: true,
    model: "model",
    embed: vi.fn().mockResolvedValue({ vectors: [vector], tokens: 2 }),
  };
  const usage = { record: vi.fn() };
  const retrieve = new RetrieveKnowledgeUseCase(
    files,
    new EmbeddingService(provider, usage),
  );
  return { retrieve, files, provider, usage, vector };
}
it("embeds only the query and records its usage against the authenticated account", async () => {
  const { retrieve, files, provider, usage, vector } = setup();
  const references = [
    { name: "prices.txt", passage: 1, fileId: "id", excerpt: "price" },
  ];
  files.hybrid.mockResolvedValue(references);
  expect(await retrieve.execute("own", "cost", true)).toEqual({
    mode: "hybrid",
    references,
  });
  expect(files.hasVectors).toHaveBeenCalledWith("own", "model");
  expect(provider.embed).toHaveBeenCalledExactlyOnceWith(["cost"]);
  expect(usage.record).toHaveBeenCalledWith("own", "model", 2);
  expect(files.hybrid).toHaveBeenCalledWith("own", "cost", "model", vector);
});
it.each(["disabled", "no key", "no vectors", "outage"])(
  "retains text search for %s",
  async (why) => {
    const { retrieve, files, provider } = setup();
    provider.configured = why !== "no key";
    files.hasVectors.mockResolvedValue(why !== "no vectors");
    provider.embed.mockRejectedValue(new Error("private"));
    expect(await retrieve.execute("own", "cost", why !== "disabled")).toEqual({
      mode: "text",
      references: [],
    });
    expect(provider.embed).toHaveBeenCalledTimes(why === "outage" ? 1 : 0);
    expect(files.hybrid).not.toHaveBeenCalled();
    expect(files.search).toHaveBeenCalledWith("own", "cost");
  },
);
