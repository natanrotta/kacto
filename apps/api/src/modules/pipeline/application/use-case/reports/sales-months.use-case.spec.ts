import { SalesMonthsUseCase } from "./sales-months.use-case";
import { ForbiddenError } from "@shared/error";
const command = {
  period: "2026-03",
  key: "id",
  quantity: 0,
  cents: 200000,
  reason: "value",
};
function setup() {
  const snapshot = { zone: "America/Sao_Paulo", months: [], adjustments: [] };
  const repo = {
    read: vi.fn().mockResolvedValue(snapshot),
    adjust: vi.fn(),
    configure: vi.fn(),
  };
  return { repo, snapshot, sut: new SalesMonthsUseCase(repo) };
}
describe("SalesMonthsUseCase", () => {
  it("keeps the reviewed effective month on a later change", async () => {
    const { sut, repo } = setup();
    const change = { actor: "user", effectiveMonth: "2028-03" };
    await sut.configure("a", "UTC", change);
    expect(repo.configure).toHaveBeenCalledWith("a", "UTC", change);
  });
  it("uses the same scope for configuration and the resulting report", async () => {
    const { sut, repo, snapshot } = setup();
    expect(await sut.configure("a", snapshot.zone)).toEqual(snapshot);
    expect(repo.configure).toHaveBeenCalledWith("a", snapshot.zone);
    expect(repo.read).toHaveBeenCalledWith("a");
  });
  it("preserves the adjustment intent and only reads after success", async () => {
    const { sut, repo, snapshot } = setup();
    expect(await sut.adjust("a", "u", command)).toEqual(snapshot);
    expect(repo.adjust).toHaveBeenCalledWith("a", "u", command);
    expect(repo.read).toHaveBeenCalledWith("a");
  });
  it("never reads a report on permission loss", async () => {
    const { sut, repo } = setup();
    repo.adjust.mockRejectedValue(new ForbiddenError());
    await expect(sut.adjust("a", "u", command)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(repo.read).not.toHaveBeenCalled();
  });
});
