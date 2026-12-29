import type { Request, Response } from "express";
import { container } from "tsyringe";
import { ManageOperationUseCase } from "../../application/use-case/operations/manage-operation.use-case";
import { PAGE_MEDIA_TYPE } from "@pingo/shared-types";
import { operationController } from "./operation.controller";
it("uses the session identity and passes the validated command once", async () => {
  const execute = vi.fn().mockResolvedValue({ traces: [] });
  container.registerInstance(ManageOperationUseCase, {
    execute,
  } as unknown as ManageOperationUseCase);
  try {
    const req = {
      auth: {
        userId: "u",
        accountId: "a",
        active: { features: ["AI_ACTIONS"] },
      },
      headers: { accept: PAGE_MEDIA_TYPE },
      body: { action: "get" },
    } as unknown as Request;
    const json = vi.fn();
    const res = {
      type: vi.fn(),
      status: vi.fn().mockReturnValue({ json }),
    } as unknown as Response;
    await operationController(req, res);
    expect(execute).toHaveBeenCalledWith(
      { userId: "u", accountId: "a", features: ["AI_ACTIONS"] },
      req.body,
    );
    expect(json).toHaveBeenCalledWith({ ok: true, data: { traces: [] } });
  } finally {
    container.reset();
  }
});
