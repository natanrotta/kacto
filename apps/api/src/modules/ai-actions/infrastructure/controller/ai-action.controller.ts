import { calendarAccess } from "@modules/ai-actions/domain/value-object/calendar-visibility";
import type { NextFunction } from "express";
import { aiActionNotFound } from "../../application/use-case/actions/ai-action-errors";
import type { PageQuery } from "@shared/util/created-page";
import { Request, Response } from "express";
import { container } from "tsyringe";
import type { AdjustAiActionDTO } from "@modules/ai-actions/application/dto/ai-action.dto";
import {
  AssumeHandoffUseCase,
  DecideAiActionUseCase,
  GetAiActionUseCase,
  GetAiSummaryUseCase,
  ListAiActionsUseCase,
  ResolveInterruptedActionUseCase,
  ReturnHandoffUseCase,
} from "@modules/ai-actions/application/use-case/actions";

function canReviewCalendar(req: Request) {
  const seat = req.auth.active;
  return seat?.role === "ADMIN" && calendarAccess(seat.features);
}
/** What the agents did and what waits for the user (Pendentes, Histórico). */
export class AiActionController {
  async guardCalendar(req: Request, _res: Response, next: NextFunction) {
    const access = canReviewCalendar(req);
    if (
      !(access && access.contacts && access.pipeline) &&
      (await container
        .resolve(GetAiActionUseCase)
        .isHiddenCalendarAction(
          req.auth.accountId,
          req.params["id"] as string,
          access,
        ))
    )
      throw aiActionNotFound();
    next();
  }
  async list(req: Request, res: Response): Promise<Response> {
    const data = await container.resolve(ListAiActionsUseCase).execute({
      ...req.body,
      accountId: req.auth.accountId,
      includeCalendar: canReviewCalendar(req),
    });
    return res.status(200).json({ ok: true, data });
  }

  async get(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const modules = req.auth.active?.features;
    const data = await container.resolve(GetAiActionUseCase).execute({
      accountId: req.auth.accountId,
      actionId: id,
      ...(modules && { modules }),
    });
    return res.status(200).json({ ok: true, data });
  }

  async events(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(GetAiActionUseCase)
      .events(req.auth.accountId, id, req.query as unknown as PageQuery);
    return res.status(200).json({ ok: true, data });
  }

  async assume(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container.resolve(AssumeHandoffUseCase).execute({
      accountId: req.auth.accountId,
      userId: req.auth.userId,
      actionId: id,
    });
    return res.status(200).json({ ok: true, data });
  }

  async approve(req: Request, res: Response): Promise<Response> {
    return this.decide(req, res, "approved");
  }

  async refuse(req: Request, res: Response): Promise<Response> {
    return this.decide(req, res, "refused");
  }

  /** A no that leaves the work with the agent, and says what to change. */
  async adjust(req: Request, res: Response): Promise<Response> {
    const { reason } = req.body as AdjustAiActionDTO;
    return this.decide(req, res, "refused", reason);
  }

  async close(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container.resolve(ReturnHandoffUseCase).execute({
      accountId: req.auth.accountId,
      userId: req.auth.userId,
      actionId: id,
    });
    return res.status(200).json({ ok: true, data });
  }

  async confirm(req: Request, res: Response): Promise<Response> {
    return this.resolve(req, res, "done");
  }

  async retry(req: Request, res: Response): Promise<Response> {
    return this.resolve(req, res, "again");
  }

  private async resolve(
    req: Request,
    res: Response,
    answer: "done" | "again",
  ): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(ResolveInterruptedActionUseCase)
      .execute({
        accountId: req.auth.accountId,
        userId: req.auth.userId,
        actionId: id,
        answer,
      });
    return res.status(200).json({ ok: true, data });
  }

  private async decide(
    req: Request,
    res: Response,
    decision: "approved" | "refused",
    adjustReason?: string,
  ): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container.resolve(DecideAiActionUseCase).execute({
      accountId: req.auth.accountId,
      userId: req.auth.userId,
      actionId: id,
      decision,
      ...(adjustReason && { adjustReason }),
    });
    return res.status(200).json({ ok: true, data });
  }

  async summary(req: Request, res: Response): Promise<Response> {
    const data = await container
      .resolve(GetAiSummaryUseCase)
      .execute(req.auth.accountId, canReviewCalendar(req));
    return res.status(200).json({ ok: true, data });
  }
}
