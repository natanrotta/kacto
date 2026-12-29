import { SendInvitationUseCase } from "./send-invitation.use-case";
import { mockAppConfig } from "@test/mocks";
it("never wakes a delivery before its invitation commits", async () => {
  const intent = { id: "i", payload: "sealed" };
  const deferred = { prepare: vi.fn().mockReturnValue(intent), wake: vi.fn() };
  const store = {
    invite: vi
      .fn()
      .mockRejectedValueOnce(new Error("rollback"))
      .mockResolvedValueOnce(undefined),
    deliveryFailed: vi.fn(),
  };
  const mail = { send: vi.fn(), deferred };
  const send = new SendInvitationUseCase(store, mail, mockAppConfig());
  const run = () =>
    send.execute(
      { accountId: "a", userId: "u" },
      { email: "a@example.org", role: "USER", features: [] },
    );
  await expect(run()).rejects.toThrow("rollback");
  expect(deferred.wake).not.toHaveBeenCalled();
  await run();
  expect(deferred.wake).toHaveBeenCalledExactlyOnceWith(intent);
  expect(mail.send).not.toHaveBeenCalled();
  expect(store.invite.mock.calls[1]?.[3]).toEqual(intent);
});
