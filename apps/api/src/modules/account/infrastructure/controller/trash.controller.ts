import type { Request, Response } from "express";
import { container } from "tsyringe";
import { TrashUseCase } from "../../application/use-case/trash.use-case";

export class TrashController {
  async list(req: Request, res: Response) {
    const data = await container.resolve(TrashUseCase).list(req.auth, req.body);
    return res.json({ ok: true, data });
  }
  async preview(req: Request, res: Response) {
    const data = await container
      .resolve(TrashUseCase)
      .preview(req.auth, req.body);
    return res.json({ ok: true, data });
  }
  async restore(req: Request, res: Response) {
    await container.resolve(TrashUseCase).restore(req.auth, req.body);
    return res.status(204).send();
  }
}
