import { ChangeMemberUseCase } from "./change-member.use-case";
it("keeps the authenticated scope and propagates a rejected change", async () => {
  const store = { change: vi.fn().mockRejectedValue(new Error("rejected")) };
  await expect(
    new ChangeMemberUseCase(store).execute(
      { userId: "user", accountId: "a" },
      "id",
      "TRANSFER",
      "USER",
      [],
    ),
  ).rejects.toThrow("rejected");
  expect(store.change).toHaveBeenCalledExactlyOnceWith(
    { userId: "user", accountId: "a" },
    "id",
    "TRANSFER",
    "USER",
    [],
  );
});
