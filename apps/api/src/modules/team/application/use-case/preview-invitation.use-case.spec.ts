import { PreviewInvitationUseCase } from "./preview-invitation.use-case";
it("keeps the authenticated scope and propagates a rejected preview", async () => {
  const store = { preview: vi.fn().mockRejectedValue(new Error("rejected")) };
  await expect(
    new PreviewInvitationUseCase(store).execute("user", "token"),
  ).rejects.toThrow("rejected");
  expect(store.preview).toHaveBeenCalledExactlyOnceWith("user", "token");
});
