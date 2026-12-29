import type { Request, Response } from "express";
import { container } from "tsyringe";
import { ManageFeaturesUseCase } from "../../application/use-case/manage-features.use-case";
export class PlatformController {
  async preview(req: Request, res: Response) {
    const data = await container
      .resolve(ManageFeaturesUseCase)
      .execute(req.auth.userId, String(req.params["id"]), req.body.keys);
    return res.json({ ok: true, data });
  }
  async commit(req: Request, res: Response) {
    const data = await container
      .resolve(ManageFeaturesUseCase)
      .execute(
        req.auth.userId,
        String(req.params["id"]),
        req.body.keys,
        req.body,
      );
    return res.json({ ok: true, data });
  }
}
