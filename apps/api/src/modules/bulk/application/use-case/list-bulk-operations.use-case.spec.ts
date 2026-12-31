import "reflect-metadata";
import { ListBulkOperationsUseCase } from "./list-bulk-operations.use-case";
it.each(["USER", "ADMIN"])(
  "restricts %s by account, channel and owner",
  async (role) => {
    const store = { list: vi.fn(), markSeen: vi.fn(), cancel: vi.fn() };
    await new ListBulkOperationsUseCase(store).execute({
      userId: "u",
      accountId: "a",
      active: { role, features: ["CONTACTS"] },
    });
    expect(store.list).toHaveBeenCalledWith({
      userId: "u",
      accountId: "a",
      kinds: ["contact"],
      includeUnassigned: role === "ADMIN",
    });
  },
);
