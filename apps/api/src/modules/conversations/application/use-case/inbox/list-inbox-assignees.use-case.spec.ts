import { InMemoryConversationsRepository } from "@modules/conversations/test/in-memory-conversations.repository";
import { ListInboxAssigneesUseCase } from "./list-inbox-assignees.use-case";
it("restricts the assignee cursor to the user and visible devices", async () => {
  const repo = new InMemoryConversationsRepository();
  const read = vi.spyOn(repo, "listInboxAssignees").mockResolvedValue(
    ["aa", "bb"].map((id) => ({
      type: "agent" as const,
      id,
      key: "private",
      name: id,
      color: 1,
    })),
  );
  const useCase = new ListInboxAssigneesUseCase(repo);
  const first = await useCase.execute("account", "member", ["d"], { limit: 1 });
  expect(read).toHaveBeenCalledWith(
    "account",
    ["d"],
    expect.objectContaining({ take: 2 }),
  );
  expect(first.items).toEqual([
    { id: "aa", type: "agent", name: "aa", color: 1 },
  ]);
  const cursor = first.meta.nextCursor!;
  expect(cursor).toBeTruthy();
  await expect(
    useCase.execute("account", "member", ["e"], { cursor }),
  ).rejects.toMatchObject({ statusCode: 400 });
  await expect(
    useCase.execute("account", "other", ["d"], { cursor }),
  ).rejects.toMatchObject({ statusCode: 400 });
  expect(read).toHaveBeenCalledOnce();
});
