import "reflect-metadata";
import { MarkBulkSeenUseCase } from "./mark-bulk-seen.use-case";
it.each(["USER", "ADMIN"])(
  "restricts %s by account, channel and owner",
  async (role) => {
    const store = { list: vi.fn(), markSeen: vi.fn(), cancel: vi.fn() };
    await new MarkBulkSeenUseCase(store).execute(
      { userId: "u", accountId: "a", active: { role, features: ["CONTACTS"] } },
      "id",
    );
    expect(store.markSeen).toHaveBeenCalledWith(
      {
        userId: "u",
        accountId: "a",
        kinds: ["contact"],
        includeUnassigned: role === "ADMIN",
      },
      "id",
    );
  },
);
