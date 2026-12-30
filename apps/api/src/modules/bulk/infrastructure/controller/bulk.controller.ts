import { CancelBulkUseCase } from "../../application/use-case/cancel-bulk.use-case";
import type { Request, Response } from "express";
import { container } from "tsyringe";
import { ListBulkOperationsUseCase } from "../../application/use-case/list-bulk-operations.use-case";
import { MarkBulkSeenUseCase } from "../../application/use-case/mark-bulk-seen.use-case";
export class BulkController {
  async cancel(req: Request, res: Response) {
    const data = await container
      .resolve(CancelBulkUseCase)
      .execute(req.auth, String(req.params["id"]));
    return res.json({ ok: true, data });
  }
  async list(req: Request, res: Response) {
    const data = await container
      .resolve(ListBulkOperationsUseCase)
      .execute(req.auth);
    return res.json({ ok: true, data });
  }
  async seen(req: Request, res: Response) {
    await container
      .resolve(MarkBulkSeenUseCase)
      .execute(req.auth, String(req.params["id"]));
    return res.status(204).end();
  }
}
