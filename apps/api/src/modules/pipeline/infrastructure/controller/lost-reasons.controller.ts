import { legacyPosition, cursorResponse } from "@core/http/page-response";
import { Request, Response } from "express";
import { container } from "tsyringe";
import {
  CreateLostReasonUseCase,
  ListLostReasonsUseCase,
} from "@modules/pipeline/application/use-case/lost-reasons";
import type { PickerPageQuery } from "@shared/dto/common.dto";

/** The account's lost reasons, picked when a deal is lost. */
export class LostReasonsController {
  async list(req: Request, res: Response): Promise<Response> {
    const data = await container.resolve(ListLostReasonsUseCase).execute({
      ...(req.query as unknown as PickerPageQuery),
      ...legacyPosition(req),
      accountId: req.auth.accountId,
    });
    return cursorResponse(req, res, data, "reasons");
  }

  /** 201 when made; 200 with the one that already had the label. */
  async create(req: Request, res: Response): Promise<Response> {
    const { reason, created } = await container
      .resolve(CreateLostReasonUseCase)
      .execute({ ...req.body, accountId: req.auth.accountId });
    return res.status(created ? 201 : 200).json({ ok: true, data: reason });
  }
}
