import type { Request, Response } from "express";
import { container } from "tsyringe";
import type {
  AdminSiteLeadPage,
  ApiSuccessResponse,
} from "@kacto/shared-types";
import { ListSiteLeadsUseCase } from "../../application/use-case/list-site-leads.use-case";

export class SiteLeadAdminController {
  async search(req: Request, res: Response): Promise<Response> {
    const { data, meta } = await container
      .resolve(ListSiteLeadsUseCase)
      .execute(req.adminAuth!.userId, req.body);
    return res.status(200).json({
      ok: true,
      data: { items: data, meta: { ...meta, mode: "page" } },
    } satisfies ApiSuccessResponse<AdminSiteLeadPage>);
  }
}
