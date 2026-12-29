import { ListTeamUseCase } from "./list-team.use-case";
it("keeps the authenticated scope and propagates a rejected list", async () => {
  const store = { list: vi.fn().mockRejectedValue(new Error("rejected")) };
  await expect(
    new ListTeamUseCase(store).execute(
      { userId: "user", accountId: "a" },
      { search: "alice" },
    ),
  ).rejects.toThrow("rejected");
  expect(store.list).toHaveBeenCalledExactlyOnceWith(
    { userId: "user", accountId: "a" },
    { search: "alice" },
  );
});
