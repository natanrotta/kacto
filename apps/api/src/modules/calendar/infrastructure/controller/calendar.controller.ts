import { container } from "tsyringe";
import type { Request, Response } from "express";
import { CalendarUseCase } from "../../application/use-case/calendar.use-case";
function actor({ auth }: Request) {
  return {
    accountId: auth.accountId,
    userId: auth.userId,
    admin: auth.active?.role === "ADMIN",
    contacts: !!auth.active?.features.includes("CONTACTS"),
    pipeline: !!auth.active?.features.includes("PIPELINE"),
  };
}
export class CalendarController {
  async list(req: Request, res: Response) {
    const data = await container
      .resolve(CalendarUseCase)
      .list(actor(req), req.body);
    return res.json({ ok: true, data });
  }
  async members(req: Request, res: Response) {
    const data = await container
      .resolve(CalendarUseCase)
      .members(actor(req), req.query["cursor"] as string | undefined);
    return res.json({ ok: true, data });
  }
  async settings(req: Request, res: Response) {
    const data = await container.resolve(CalendarUseCase).settings(actor(req));
    return res.json({ ok: true, data });
  }
  async configure(req: Request, res: Response) {
    const data = await container
      .resolve(CalendarUseCase)
      .configure(actor(req), req.body);
    return res.json({ ok: true, data });
  }
  async check(req: Request, res: Response) {
    const data = await container
      .resolve(CalendarUseCase)
      .check(actor(req), req.body);
    return res.json({ ok: true, data });
  }
  async availability(req: Request, res: Response) {
    const data = await container
      .resolve(CalendarUseCase)
      .availability(actor(req), req.body);
    return res.json({ ok: true, data });
  }
  async save(req: Request, res: Response) {
    const id = req.params["id"] as string | undefined;
    const data = await container
      .resolve(CalendarUseCase)
      .save(actor(req), req.body, id, req.auth.language);
    return res.status(id ? 200 : 201).json({ ok: true, data });
  }
  async remove(req: Request, res: Response) {
    const data = await container
      .resolve(CalendarUseCase)
      .remove(actor(req), req.params["id"] as string, req.body.version);
    return res.json({ ok: true, data });
  }
  async confirm(req: Request, res: Response) {
    const data = await container
      .resolve(CalendarUseCase)
      .confirm(req.body.token);
    return res.json({ ok: true, data });
  }
}
