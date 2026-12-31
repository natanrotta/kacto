import { boardWorld } from "@modules/pipeline/test/pipeline-world";
import { NotFoundError } from "@shared/error";
import { DealTimelineUseCase } from "./deal-timeline.use-case";
describe("DealTimelineUseCase", () => {
  const scope = {
    accountId: "a",
    userId: "u",
    channels: ["WHATSAPP"],
    dealId: "d",
    chatId: "c",
  };
  it("links one chat per deal and keeps unrelated conversations private", async () => {
    const { deals } = await boardWorld();
    const sut = new DealTimelineUseCase(deals);
    expect(await sut.execute(scope)).toEqual({ linked: false });
    expect(await sut.execute({ ...scope, linked: true })).toEqual({
      linked: true,
    });
    expect(await sut.execute({ ...scope, chatId: "other" })).toEqual({
      linked: false,
    });
    expect(await sut.execute({ ...scope, linked: false })).toEqual({
      linked: false,
    });
  });
  it("distinguishes an inaccessible chat from an unlinked chat", async () => {
    const { deals } = await boardWorld();
    vi.spyOn(deals, "timeline").mockResolvedValue(null);
    const sut = new DealTimelineUseCase(deals);
    await expect(sut.execute(scope)).rejects.toBeInstanceOf(NotFoundError);
  });
});
