import { InMemoryCacheProvider } from "@test/mocks/in-memory-cache.provider";
import { cachedBlock } from "./context-cache";

describe("agent context cache", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it("shares in-flight reads, bounds idle renewal and rebuilds at maximum age", async () => {
    vi.useFakeTimers({ now: 0 });
    const cache = Object.assign(new InMemoryCacheProvider(), {
      renewIfUnchanged: vi.fn(async () => {}),
    });
    const write = vi.spyOn(cache, "set");
    const load = vi.fn(async () => ["answer"]);
    const check = vi.fn(async () => {});
    const get = () =>
      cachedBlock(
        cache,
        "transcript",
        ["account", "chat", "version"],
        load,
        check,
      );
    await Promise.all([get(), get(), get()]);
    expect(load).toHaveBeenCalledOnce();
    expect(check).toHaveBeenCalledOnce();
    expect(write).toHaveBeenCalledWith(
      expect.stringMatching(/^ctx:v1:transcript:/),
      expect.any(String),
      900,
    );
    for (const minute of [10, 20, 30, 40, 50, 59]) {
      vi.setSystemTime(minute * 60000);
      await get();
    }
    expect(cache.renewIfUnchanged).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.any(String),
      60,
    );
    expect(load).toHaveBeenCalledOnce();
    vi.setSystemTime(3600000);
    await get();
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("does not cache a value whose revision changed during loading, or depend on Redis for correctness", async () => {
    const cache = new InMemoryCacheProvider();
    const load = vi.fn(async () => ["fresh"]);
    const check = vi
      .fn()
      .mockRejectedValueOnce(new Error("stale"))
      .mockResolvedValue(undefined);
    const get = () => cachedBlock(cache, "fields", "scope", load, check);
    await expect(get()).rejects.toThrow("stale");
    expect(cache.calls.set).toBe(0);
    await get();
    await get();
    expect(load).toHaveBeenCalledTimes(2);
    cache.available = false;
    expect(await get()).toEqual(["fresh"]);
    expect(load).toHaveBeenCalledTimes(3);
  });
});
