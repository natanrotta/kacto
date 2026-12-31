import { CancelBulkUseCase } from "./cancel-bulk.use-case";
import { ConflictError } from "@shared/error";
describe("CancelBulkUseCase", () => {
  const actor = { accountId: "a", userId: "u" };
  function setup() {
    const store = { list: vi.fn(), cancel: vi.fn(), markSeen: vi.fn() };
    return { store, sut: new CancelBulkUseCase(store) };
  }
  it.each([
    ["ADMIN", ["CONTACTS"], ["contact"], true],
    ["USER", ["PIPELINE"], ["deal"], false],
    ["USER", [], [], false],
  ] as const)(
    "retains account, actor and scope for %s with %j",
    async (role, features, kinds, includeUnassigned) => {
      const { sut, store } = setup();
      await sut.execute({ ...actor, active: { role, features } }, "op");
      expect(store.cancel).toHaveBeenCalledWith(
        { ...actor, kinds, includeUnassigned },
        "op",
      );
      expect(store.markSeen).not.toHaveBeenCalled();
    },
  );
  it("does not convert a committed batch to cancelled", async () => {
    const { sut, store } = setup();
    store.cancel.mockRejectedValue(new ConflictError("committed"));
    await expect(sut.execute(actor, "op")).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(store.cancel).toHaveBeenCalledWith(
      { ...actor, kinds: [], includeUnassigned: false },
      "op",
    );
  });
});
