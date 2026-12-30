import { Router } from "express";
import { asyncHandler, validateRequest } from "@core/http/middlewares";
import { UuidParamSchema } from "@shared/dto/common.dto";
import { BulkController } from "../controller/bulk.controller";
const controller = new BulkController();
export const bulkRoutes = Router();
bulkRoutes.get("/", asyncHandler(controller.list));
bulkRoutes.post(
  "/:id/seen",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(controller.seen),
);

bulkRoutes.post(
  "/:id/cancel",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(controller.cancel),
);
