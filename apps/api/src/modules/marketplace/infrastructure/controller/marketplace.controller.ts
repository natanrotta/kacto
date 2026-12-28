import { Request, Response } from "express";
import { container } from "tsyringe";
import {
  ApplyMarketplaceModelUseCase,
  GetMarketplaceModelUseCase,
  ListMarketplaceModelsUseCase,
  UninstallMarketplaceModelUseCase,
} from "@modules/marketplace/application/use-case/models";
import type { MarketplaceSeat } from "@modules/marketplace/domain/value-object/marketplace-model";
import { ForbiddenError } from "@shared/error";

function seatOf(req: Request): MarketplaceSeat {
  if (!req.auth.active) throw new ForbiddenError();
  return req.auth.active;
}

/** The catalog of ready-made models, and applying one to the account. */
export class MarketplaceController {
  async list(req: Request, res: Response): Promise<Response> {
    const data = await container
      .resolve(ListMarketplaceModelsUseCase)
      .execute(req.auth.accountId, seatOf(req));
    return res.status(200).json({ ok: true, data });
  }

  async get(req: Request, res: Response): Promise<Response> {
    const { key } = req.params as { key: string };
    const data = await container
      .resolve(GetMarketplaceModelUseCase)
      .execute(req.auth.accountId, seatOf(req), key, {
        includeInstallation: true,
      });
    return res.status(200).json({ ok: true, data });
  }

  async apply(req: Request, res: Response): Promise<Response> {
    const { key } = req.params as { key: string };
    const data = await container.resolve(ApplyMarketplaceModelUseCase).execute({
      ...req.body,
      key,
      seat: seatOf(req),
      accountId: req.auth.accountId,
      userId: req.auth.userId,
    });
    return res.status(201).json({ ok: true, data });
  }

  async uninstall(req: Request, res: Response): Promise<Response> {
    const { key } = req.params as { key: string };
    await container
      .resolve(UninstallMarketplaceModelUseCase)
      .execute(req.auth.accountId, seatOf(req), key);
    return res.status(204).send();
  }
}
