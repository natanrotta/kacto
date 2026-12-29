import type { Request, Response } from "express";
import { container } from "tsyringe";
import type { ApiSuccessResponse, SiteLeadDTO } from "@kacto/shared-types";
import { JoinWaitlistUseCase } from "../../application/use-case/join-waitlist.use-case";

export class SiteLeadController {
  async create(
    req: Request<unknown, unknown, SiteLeadDTO>,
    res: Response,
  ): Promise<Response> {
    await container.resolve(JoinWaitlistUseCase).execute(req.body);
    // Never disclose whether this address was already on the list.
    return res
      .status(200)
      .json({ ok: true, data: null } satisfies ApiSuccessResponse<null>);
  }
}
