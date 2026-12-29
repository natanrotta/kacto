import { inOrderOf } from "./in-order-of";
it("keeps requested order and repeated IDs while skipping deleted rows", () => {
  const rows = [{ id: "a" }, { id: "b" }];
  expect(inOrderOf(["b", "z", "a", "b"], rows)).toEqual([
    rows[1],
    rows[0],
    rows[1],
  ]);
});
