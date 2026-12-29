import { readiness } from "./readiness";
it("requires registration, a healthy database and no drain", async () => {
  const state = { registered: false, draining: false };
  const sql = vi
    .fn()
    .mockRejectedValueOnce(Error("unavailable"))
    .mockResolvedValue(undefined);
  const check = readiness(state, sql);
  expect(await check()).toBe(false);
  expect(sql).not.toHaveBeenCalled();
  state.registered = true;
  expect(await check()).toBe(false);
  expect(await check()).toBe(true);
  state.draining = true;
  expect(await check()).toBe(false);
});
