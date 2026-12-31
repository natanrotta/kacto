import type { Request, Response } from "express";
import { container } from "tsyringe";
import { SalesMonthsUseCase } from "../../application/use-case/reports/sales-months.use-case";

export class SalesMonthsController {
  async read(req: Request, res: Response) {
    const data = await container
      .resolve(SalesMonthsUseCase)
      .read(req.auth.accountId);
    return res.json({ ok: true, data });
  }
  async configure(req: Request, res: Response) {
    const service = container.resolve(SalesMonthsUseCase);
    const { accountId, userId } = req.auth;
    const { zone, effectiveMonth } = req.body;
    const data = effectiveMonth
      ? await service.configure(accountId, zone, {
          effectiveMonth,
          actor: userId,
        })
      : await service.configure(accountId, zone);
    return res.json({ ok: true, data });
  }
  async adjust(req: Request, res: Response) {
    const data = await container
      .resolve(SalesMonthsUseCase)
      .adjust(req.auth.accountId, req.auth.userId, req.body);
    return res.json({ ok: true, data });
  }
}
