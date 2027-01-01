import { Router } from "express";
import {
  asyncHandler,
  supportAuthMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import { ListSiteLeadsSchema } from "../../application/dto/list-site-leads.dto";
import { SiteLeadAdminController } from "../controller/site-lead-admin.controller";

/** `/api/admin/site-leads`: the waitlist, read by the admin panel only. */
export const siteLeadAdminRoutes = Router();
const controller = new SiteLeadAdminController();

siteLeadAdminRoutes.post(
  "/search",
  supportAuthMiddleware(),
  validateRequest({ body: ListSiteLeadsSchema }),
  asyncHandler(controller.search.bind(controller)),
);
