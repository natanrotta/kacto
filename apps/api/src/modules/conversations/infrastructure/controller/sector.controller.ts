import type { Request, Response } from "express";
import { container } from "tsyringe";
import { SectorsUseCase } from "@modules/conversations/application/use-case/sectors/sectors.use-case";

export class SectorController {
  async list(req: Request, res: Response, withMembers = false) {
    const data = await container
      .resolve(SectorsUseCase)
      .list(req.auth.accountId, req.body, withMembers);
    return res.json({ ok: true, data });
  }
  async assign(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    await container
      .resolve(SectorsUseCase)
      .assign(req.auth.accountId, id, req.body.sectorId);
    return res.status(204).send();
  }
  async save(req: Request, res: Response) {
    const { id } = req.params as { id?: string };
    const data = await container
      .resolve(SectorsUseCase)
      .save(req.auth.accountId, req.body, id);
    return res.status(id ? 200 : 201).json({ ok: true, data: { id: data } });
  }
  async remove(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    await container.resolve(SectorsUseCase).remove(req.auth.accountId, id);
    return res.status(204).send();
  }
}
