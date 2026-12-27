import { file, key, mockFiles } from "../../test/files";
import { EmbeddingService } from "../service/embedding.service";
import { ProcessFileUseCase } from "./process-file.use-case";

const claim = { ...key, ...file, revision: 1, attempts: 1 };
function setup() {
  const files = mockFiles();
  files.claim.mockResolvedValue(claim);
  const reader = { extract: vi.fn().mockResolvedValue("um texto") };
  const provider = {
    configured: true,
    model: "test",
    embed: vi.fn(async (texts: string[]) => ({
      vectors: texts.map(() => Array<number>(1536).fill(0.1)),
      tokens: texts.length * 3,
    })),
  };
  const usage = { record: vi.fn() };
  const run = () =>
    new ProcessFileUseCase(
      files,
      reader,
      new EmbeddingService(provider, usage),
    ).execute(key);
  return { files, reader, provider, usage, run };
}

describe("ProcessFileUseCase", () => {
  it("batches, records usage per batch and publishes once", async () => {
    const { files, provider, reader, usage, run } = setup();
    reader.extract.mockResolvedValue("a".repeat(100000));
    await run();
    expect(provider.embed).toHaveBeenCalledTimes(2);
    expect(usage.record).toHaveBeenCalledWith(key.accountId, "test", 96);
    expect(usage.record).toHaveBeenCalledTimes(2);
    expect(files.publish).toHaveBeenCalledExactlyOnceWith(
      claim,
      expect.any(Array),
      "test",
    );
  });

  it.each(["", null, " \n\0 "])(
    "does not send a scan or empty file to the model",
    async (text) => {
      const { files, reader, provider, run } = setup();
      reader.extract.mockResolvedValue(text);
      await run();
      expect(files.fail).toHaveBeenCalledWith(claim, "unreadable");
      expect(provider.embed).not.toHaveBeenCalled();
    },
  );

  it("publishes text search only without credentials", async () => {
    const { files, provider, run } = setup();
    provider.configured = false;
    await run();
    expect(files.publish).toHaveBeenCalledWith(
      claim,
      [{ content: "um texto", vector: null }],
      null,
    );
    expect(provider.embed).not.toHaveBeenCalled();
  });

  it("does not publish partial data on a malformed vector", async () => {
    const { files, provider, run } = setup();
    provider.embed.mockResolvedValue({ vectors: [[1, 2]], tokens: 5 });
    await run();
    expect(files.fail).toHaveBeenCalledWith(claim, "embedding");
    expect(files.publish).not.toHaveBeenCalled();
  });

  it("stops sending data after the version is deleted between batches", async () => {
    const { files, provider, reader, usage, run } = setup();
    reader.extract.mockResolvedValue("a".repeat(100000));
    files.renew.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await run();
    expect(provider.embed).toHaveBeenCalledOnce();
    expect(usage.record).toHaveBeenCalledOnce();
    expect(files.publish).not.toHaveBeenCalled();
    expect(files.fail).not.toHaveBeenCalled();
  });

  it("checks the extraction ceiling before trimming whitespace", async () => {
    const { files, provider, reader, run } = setup();
    reader.extract.mockResolvedValue("a".repeat(500000) + " ");
    await run();
    expect(files.fail).toHaveBeenCalledWith(claim, "tooLong");
    expect(provider.embed).not.toHaveBeenCalled();
  });

  it("ignores stale jobs", async () => {
    const { files, reader, run } = setup();
    files.claim.mockResolvedValue(null);
    await run();
    expect(reader.extract).not.toHaveBeenCalled();
  });
});
