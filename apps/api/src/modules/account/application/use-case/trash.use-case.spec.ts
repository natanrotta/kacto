import { TrashUseCase } from "./trash.use-case";
import { ValidationError } from "@shared/error";
const actor = { accountId: "account-1", userId: "user-1" };
const target = {
  entity: "contact" as const,
  id: "c",
  version: "3",
  generation: "deleted-1",
};
function setup() {
  const repo = { list: vi.fn(), restore: vi.fn(), preview: vi.fn() };
  return { repo, sut: new TrashUseCase(repo) };
}
describe("TrashUseCase", () => {
  it("restores only selected dependencies and passes their versions", async () => {
    const { sut, repo } = setup();
    const input = {
      target,
      dependents: [{ ...target, id: "d", entity: "deal" as const }],
    };
    await sut.restore(actor, input);
    expect(repo.restore).toHaveBeenCalledWith(actor, input);
  });
  it("rejects a repeated record even with two generations", () => {
    const { sut, repo } = setup();
    expect(() =>
      sut.restore(actor, {
        target,
        dependents: [{ ...target, generation: "other" }],
      }),
    ).toThrow(ValidationError);
    expect(repo.restore).not.toHaveBeenCalled();
  });
  it("counts the parent in the 1000 item ceiling", async () => {
    const { sut, repo } = setup();
    const dependents = Array.from({ length: 1000 }, (_, i) => ({
      ...target,
      id: String(i),
      entity: "chat" as const,
    }));
    expect(() => sut.restore(actor, { target, dependents })).toThrow(
      ValidationError,
    );
    await sut.restore(actor, { target, dependents: dependents.slice(1) });
    expect(repo.restore).toHaveBeenCalledTimes(1);
  });
});
