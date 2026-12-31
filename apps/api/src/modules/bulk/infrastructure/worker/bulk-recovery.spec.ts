import { publishReady } from "./bulk-recovery";

it("continues past a failed transport with a bounded number of sends", async () => {
  const sent: string[] = [];
  let active = 0,
    peak = 0;
  const accounts = Array.from({ length: 100 }, (_, i) => ({
    account_id: String(i),
  }));
  expect(
    await publishReady(accounts, async (id) => {
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      if (Number(id) < 90) throw new Error("redis unavailable");
      sent.push(id);
    }),
  ).toBe(90);
  expect(peak).toBe(4);
  expect(sent).toEqual(accounts.slice(90).map((r) => r.account_id));
});
