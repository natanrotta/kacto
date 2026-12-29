import { AcceptInvitationUseCase } from "./accept-invitation.use-case";
it("keeps the authenticated scope and propagates a rejected accept", async () => {
  const store = { accept: vi.fn().mockRejectedValue(new Error("rejected")) };
  await expect(
    new AcceptInvitationUseCase(store).execute("user", "token"),
  ).rejects.toThrow("rejected");
  expect(store.accept).toHaveBeenCalledExactlyOnceWith("user", "token");
});
