import { SetServiceUseCase } from "./set-service.use-case";
import { InMemoryConversationsRepository } from "@modules/conversations/test/in-memory-conversations.repository";
import { mockJobQueue, mockLoggerProvider } from "@test/mocks";
import { ErrorCodes } from "@shared/error/error-codes";
describe("SetServiceUseCase", () => {
  function setup() {
    const repo = new InMemoryConversationsRepository();
    repo.addChat({ deviceId: "d", id: "chat", jid: "1@s.whatsapp.net" });
    const queue = mockJobQueue(),
      logger = mockLoggerProvider();
    return { queue, logger, sut: new SetServiceUseCase(repo, queue, logger) };
  }
  it.each([true, false])(
    "requests the history projection for closed=%s",
    async (closed) => {
      const { sut, queue } = setup();
      await sut.execute("account-1", "chat", "user-1", closed);
      expect(queue.enqueue).toHaveBeenCalledWith(
        "chat-history",
        {},
        { key: "timeline" },
      );
    },
  );
  it("defers a failed wake to the recurring projection", async () => {
    const { sut, queue, logger } = setup();
    queue.enqueue.mockRejectedValue(new Error("offline"));
    await sut.execute("account-1", "chat", "user-1", true);
    expect(logger.warn).toHaveBeenCalledOnce();
  });
  it("does not project an inaccessible chat", async () => {
    const { sut, queue } = setup();
    await expect(
      sut.execute("account-2", "chat", "user-1", true),
    ).rejects.toMatchObject({ code: ErrorCodes.CHAT_NOT_FOUND });
    expect(queue.enqueue).not.toHaveBeenCalled();
  });
});
