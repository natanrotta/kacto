import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { seatOf } from "@modules/marketplace/test/seat";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { UninstallMarketplaceModelUseCase } from "./uninstall-marketplace-model.use-case";

describe("UninstallMarketplaceModelUseCase", () => {
  const key = "tags-temperatura";
  it("only uninstalls the model for the requesting account", async () => {
    const repo = new InMemoryMarketplaceApplicationsRepository();
    for (const accountId of ["a", "b"]) {
      await repo.applyOnce(
        {
          accountId,
          requestId: "request-" + accountId,
          modelKey: key,
          userId: null,
        },
        async () => [],
      );
    }
    await new UninstallMarketplaceModelUseCase(repo).execute(
      "a",
      seatOf(["TAGS"]),
      key,
    );
    await expect(repo.latest("a", key)).resolves.toBeNull();
    await expect(repo.latest("b", key)).resolves.toBeTruthy();
  });

  it("rejects unavailable or unknown models before writing", async () => {
    const repo = new InMemoryMarketplaceApplicationsRepository();
    const uninstall = vi.spyOn(repo, "uninstall");
    const service = new UninstallMarketplaceModelUseCase(repo);
    await expect(service.execute("a", seatOf([]), key)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      service.execute("a", seatOf(["TAGS"]), "missing"),
    ).rejects.toMatchObject({ code: ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND });
    expect(uninstall).not.toHaveBeenCalled();
  });
});
