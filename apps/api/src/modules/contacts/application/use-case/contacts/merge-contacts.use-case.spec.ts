import { MergeContactsUseCase } from "./merge-contacts.use-case";
import { ConflictError, ValidationError } from "@shared/error";
describe("MergeContactsUseCase", () => {
  const actor = { accountId: "a", userId: "u" };
  const pair = { primary: "c1", secondary: "c2" };
  const command = { ...pair, revision: "v", useSecondary: ["field"] };
  function setup() {
    const repo = { preview: vi.fn(), confirm: vi.fn(), recover: vi.fn() };
    return { repo, sut: new MergeContactsUseCase(repo) };
  }
  it("restricts recovery to the selected contact and session", async () => {
    const { repo, sut } = setup();
    repo.recover.mockResolvedValue(1);
    expect(await sut.recover(actor, "c1")).toBe(1);
    expect(repo.recover).toHaveBeenCalledWith(actor, "c1");
  });
  it("keeps the chosen primary, revision, actor and field selection", async () => {
    const { sut, repo } = setup();
    await sut.preview(actor, pair);
    await sut.confirm(actor, command);
    expect(repo.preview).toHaveBeenCalledWith(actor, pair);
    expect(repo.confirm).toHaveBeenCalledWith(actor, command);
  });
  it("blocks self merges at both boundaries", () => {
    const { sut, repo } = setup();
    const same = { ...command, secondary: pair.primary };
    expect(() => sut.preview(actor, same)).toThrow(ValidationError);
    expect(() => sut.confirm(actor, same)).toThrow(ValidationError);
    expect(repo.preview).not.toHaveBeenCalled();
    expect(repo.confirm).not.toHaveBeenCalled();
  });
  it("requires a fresh decision for a stale preview", async () => {
    const { sut, repo } = setup();
    repo.confirm.mockRejectedValue(new ConflictError("stale"));
    await expect(sut.confirm(actor, command)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(repo.confirm).toHaveBeenCalledTimes(1);
  });
});
