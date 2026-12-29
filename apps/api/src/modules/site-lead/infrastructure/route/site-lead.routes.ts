import { Router } from "express";
import {
  asyncHandler,
  publicRateLimit,
  validateRequest,
} from "@core/http/middlewares";
import { SiteLeadDTOSchema } from "../../application/dto/site-lead.dto";
import { SiteLeadController } from "../controller/site-lead.controller";

export const siteLeadRoutes = Router();
const controller = new SiteLeadController();

siteLeadRoutes.post(
  "/",
  publicRateLimit,
  validateRequest({ body: SiteLeadDTOSchema }),
  asyncHandler(controller.create.bind(controller)),
);
