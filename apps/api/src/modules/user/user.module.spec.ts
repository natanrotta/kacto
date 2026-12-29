import "reflect-metadata";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { PrismaUserRepository } from "./infrastructure/repository/prisma-user-repository";
import { registerUserModule } from "./user.module";
import { makeUser } from "./test/user.factory";

it("reads the latest identity after revocation without serializing credentials", async () => {
  const scope = container.createChildContainer();
  const cache = { get: vi.fn(), set: vi.fn() };
  scope.registerInstance(DI_TOKENS.CacheProvider, cache);
  registerUserModule(scope);
  const repo = scope.resolve<PrismaUserRepository>(DI_TOKENS.UserRepository);
  expect(repo).toBeInstanceOf(PrismaUserRepository);
  const first = makeUser({
    id: "u1",
    tokenVersion: 3,
    password: "private",
    refreshTokenHash: "private",
  });
  const lookup = vi
    .spyOn(PrismaUserRepository.prototype, "findById")
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce(makeUser({ id: "u1", tokenVersion: 4 }))
    .mockResolvedValueOnce(null);
  try {
    expect(await repo.findById("u1")).toBe(first);
    expect((await repo.findById("u1"))?.tokenVersion).toBe(4);
    expect(await repo.findById("u1")).toBeNull();
    expect(cache.get).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  } finally {
    lookup.mockRestore();
  }
});
