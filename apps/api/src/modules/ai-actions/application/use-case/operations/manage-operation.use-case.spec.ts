import { ManageOperationUseCase } from "./manage-operation.use-case";
import type { IOperationRepository } from "../../../domain/repository/operation-repository.interface";
import type { IAgentsRepository } from "../../../domain/repository/agents-repository.interface";
import { ForbiddenError } from "@shared/error";
const config = { revision: 1, mode: "active", rules: [] };
const current = vi
  .fn()
  .mockResolvedValue({ config, managerTokenId: "manager" });
const activeManager = vi.fn().mockResolvedValue(false);
const options = vi.fn().mockResolvedValue({});
const traces = vi.fn(),
  versions = vi.fn();
const useCase = new ManageOperationUseCase(
  {
    current,
    activeManager,
    options,
    traces,
    versions,
  } as unknown as IOperationRepository,
  {} as IAgentsRepository,
);
it("checks the current grant before returning even a limited projection", async () => {
  await expect(
    useCase.execute(
      { accountId: "a", tokenId: "manager", features: [] },
      { action: "get", projection: "config" },
    ),
  ).rejects.toThrow(ForbiddenError);
  expect(activeManager).toHaveBeenCalledWith("a", "manager");
});
it("does not load traces or versions for options", async () => {
  await expect(
    useCase.execute(
      { accountId: "a", userId: "u", features: [] },
      { action: "get", projection: "options" },
    ),
  ).resolves.toEqual({ options: {} });
  expect(traces).not.toHaveBeenCalled();
  expect(versions).not.toHaveBeenCalled();
});
