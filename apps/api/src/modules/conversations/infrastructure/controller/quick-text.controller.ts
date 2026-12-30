import type { Request, Response } from "express";
import { container } from "tsyringe";
import { QuickTextsUseCase } from "@modules/conversations/application/use-case/quick-texts/quick-texts.use-case";

export class QuickTextController {
  async list(req: Request, res: Response) {
    const data = await container
      .resolve(QuickTextsUseCase)
      .list(req.auth.accountId, req.body);
    return res.json({ ok: true, data });
  }
  async save(req: Request, res: Response) {
    const { id } = req.params as { id?: string };
    const data = await container
      .resolve(QuickTextsUseCase)
      .save(req.auth.accountId, req.body, id);
    return res.status(id ? 200 : 201).json({ ok: true, data });
  }
  async remove(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    await container.resolve(QuickTextsUseCase).remove(req.auth.accountId, id);
    return res.status(204).send();
  }
}
