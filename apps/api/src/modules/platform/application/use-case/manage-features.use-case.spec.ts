import "reflect-metadata";
import { ManageFeaturesUseCase } from "./manage-features.use-case";
import type {
  FeatureTransaction,
  IPlatformRepository,
} from "../../domain/repository/platform-repository.interface";
it("rejects a non-operator before any account read", async () => {
  const tx: FeatureTransaction = {
    operator: false,
    read: vi.fn(),
    impact: vi.fn(),
    commit: vi.fn(),
  };
  const store: IPlatformRepository = {
    transaction: (_u, _a, _w, work) => work(tx),
  };
  await expect(
    new ManageFeaturesUseCase(store).execute("u", "a"),
  ).rejects.toMatchObject({ statusCode: 403 });
  expect(tx.read).not.toHaveBeenCalled();
});
