import { expect, it } from "vitest";
import { boundedShare } from "./share";
it("normalizes invalid and out-of-range ratios", () => {
  expect([-1, 0, 0.2, 1, 2, NaN].map(boundedShare)).toEqual([
    0, 0, 0.2, 1, 1, 0,
  ]);
});
