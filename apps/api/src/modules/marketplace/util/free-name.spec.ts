import { freeName } from "./free-name";

describe("freeName", () => {
  it.each([
    ["Venda", [], "Venda"],
    ["Venda", ["venda"], "Venda 2"],
    ["Venda", ["Venda", "VENDA 2", "Venda 3"], "Venda 4"],
    ["Venda", ["Venda 2"], "Venda"],
  ])("%s with %j taken is %s", (wanted, taken, expected) => {
    expect(freeName(wanted, taken, 60)).toBe(expected);
  });

  it("cuts the name, never the number", () => {
    expect(freeName("Venda longa", ["Venda long"], 10)).toBe("Venda lo 2");
    expect(freeName("Venda longa", ["Venda lon"], 9)).toBe("Venda l 2");
  });
});
