import { it, expect, vi, beforeEach } from "vitest";
import { AppError } from "@/core/errors/AppError";
import { collection } from "./collection";
import { pageHeaders } from "./page";
const get = vi.hoisted(() => vi.fn());
vi.mock("./httpClient", () => ({ httpClient: { get } }));
beforeEach(() => {
  get.mockReset();
});
const page = (value: number, nextCursor: string | null) => ({
  items: [{ id: "a", children: [value] }],
  meta: { nextCursor },
});
const read = () =>
  collection<{ id: string; children: number[] }>(
    "/groups",
    undefined,
    (a, b) => {
      a.children.push(...b.children);
    },
  );
it("restarts once after reordering without carrying stale items", async () => {
  get
    .mockResolvedValueOnce(page(0, "old"))
    .mockRejectedValueOnce(new AppError("conflict", "CONFLICT", 409))
    .mockResolvedValueOnce(page(1, "new"))
    .mockResolvedValueOnce(page(2, null));
  await expect(read()).resolves.toEqual([{ id: "a", children: [1, 2] }]);
  expect(get).toHaveBeenLastCalledWith(
    "/groups",
    expect.objectContaining({
      headers: pageHeaders,
      params: { cursor: "new" },
    }),
  );
});
it("accepts an earlier server and rejects a repeating cursor", async () => {
  get.mockResolvedValueOnce([{ id: "b" }]).mockResolvedValue(page(1, "again"));
  await expect(read()).resolves.toEqual([{ id: "b" }]);
  await expect(read()).rejects.toThrow("Repeated");
});
it("stops after a second conflict", async () => {
  const conflict = new AppError("conflict", "CONFLICT", 409);
  for (let i = 0; i < 2; i++)
    get.mockResolvedValueOnce(page(1, "next")).mockRejectedValueOnce(conflict);
  await expect(read()).rejects.toBe(conflict);
  expect(get).toHaveBeenCalledTimes(4);
});
