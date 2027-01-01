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

it("sends the invitation link in the branded HTML and text using contato", async () => {
  const store = { invite: vi.fn(), deliveryFailed: vi.fn() };
  const mail = { send: vi.fn() };
  await new SendInvitationUseCase(store, mail, mockAppConfig()).execute(
    { accountId: "a", userId: "u" },
    { email: "a@example.org", role: "USER", features: [] },
  );
  const link =
    "http://localhost:3000/#invite=" + store.invite.mock.calls[0]![2];
  const message = mail.send.mock.calls[0]![0];
  expect(message).toMatchObject({ sender: "contato", to: "a@example.org" });
  expect(message.html).toContain('alt="Kacto CRM"');
  expect(message.html).toContain(`href="${link}"`);
  expect(message.html).toContain("Revisar convite");
  expect(message.text.endsWith(link)).toBe(true);
  expect(message.text).toContain("7 dias");
});
