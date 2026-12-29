import { RevokeInvitationUseCase } from "./revoke-invitation.use-case";
it("keeps the authenticated scope and propagates a rejected revoke", async () => {
  const store = { revoke: vi.fn().mockRejectedValue(new Error("rejected")) };
  await expect(
    new RevokeInvitationUseCase(store).execute(
      { userId: "user", accountId: "a" },
      "id",
    ),
  ).rejects.toThrow("rejected");
  expect(store.revoke).toHaveBeenCalledExactlyOnceWith(
    { userId: "user", accountId: "a" },
    "id",
  );
});
