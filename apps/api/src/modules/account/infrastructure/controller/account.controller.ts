import { cursorList } from "@core/http/helpers/cursor-list";
import type { HomeQuery } from "@modules/account/application/dto/home.dto";
import { GetHomeUseCase } from "@modules/account/application/use-case/get-home.use-case";
import { Request, Response } from "express";
import { container } from "tsyringe";
import {
  CreateApiTokenUseCase,
  ListApiTokensUseCase,
  RevokeApiTokenUseCase,
} from "@modules/account/application/use-case/api-token";

import { GetBrandingUseCase } from "@modules/account/application/use-case/branding/get-branding.use-case";
import { SaveBrandingUseCase } from "@modules/account/application/use-case/branding/save-branding.use-case";

export class AccountController {
  async getHome(req: Request, res: Response): Promise<Response> {
    const {
      timeZone,
      from,
      to,
      pipelineId,
      stageId,
      assignee,
      minDays,
      agentId,
    } = req.query as HomeQuery;
    const data = await container
      .resolve(GetHomeUseCase)
      .execute(req.auth.accountId, req.auth.active?.features ?? [], timeZone, {
        from,
        to,
        pipelineId,
        stageId,
        assignee,
        minDays,
        agentId,
      });
    return res.status(200).json({ ok: true, data });
  }

  async getBranding(req: Request, res: Response): Promise<Response> {
    const data = await container
      .resolve(GetBrandingUseCase)
      .execute(req.auth.accountId);
    return res.status(200).json({ ok: true, data });
  }

  async saveBranding(req: Request, res: Response): Promise<Response> {
    const data = await container
      .resolve(SaveBrandingUseCase)
      .execute(req.auth.accountId, req.body);
    return res.status(200).json({ ok: true, data });
  }

  async listApiTokens(req: Request, res: Response): Promise<Response> {
    const useCase = container.resolve(ListApiTokensUseCase);
    return cursorList(req, res, (query) =>
      useCase.execute(req.auth.accountId, query),
    );
  }

  /** The only response that ever carries the clear token. */
  async createApiToken(req: Request, res: Response): Promise<Response> {
    const useCase = container.resolve(CreateApiTokenUseCase);
    const data = await useCase.execute({
      ...req.body,
      accountId: req.auth.accountId,
      userId: req.auth.userId,
    });
    return res.status(201).json({ ok: true, data });
  }

  async revokeApiToken(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const useCase = container.resolve(RevokeApiTokenUseCase);
    await useCase.execute({
      accountId: req.auth.accountId,
      userId: req.auth.userId,
      tokenId: id,
    });
    return res.status(204).send();
  }
}
