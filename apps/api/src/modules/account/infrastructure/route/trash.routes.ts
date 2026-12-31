import { Router } from "express";
import { z } from "zod";
import { TRASH_ENTITIES, MAX_BULK_RECORDS } from "@kacto/shared-types";
import { asyncHandler, validateRequest } from "@core/http/middlewares";
import { requireAccountAdmin } from "@core/http/middlewares/account-access";
import { TrashListSchema } from "../../application/dto/trash.dto";
import { TrashController } from "../controller/trash.controller";

const entity = z.enum(TRASH_ENTITIES);
const target = z
  .object({
    entity,
    id: z.string().uuid(),
    generation: z.string().uuid(),
    version: z.string().regex(/^\d{1,12}$/),
  })
  .strict();
const controller = new TrashController();
export const trashRoutes = Router();
trashRoutes.use(requireAccountAdmin);
trashRoutes.post(
  "/list",
  validateRequest({ body: TrashListSchema }),
  asyncHandler(controller.list),
);
trashRoutes.post(
  "/preview",
  validateRequest({ body: target }),
  asyncHandler(controller.preview),
);
trashRoutes.post(
  "/restore",
  validateRequest({
    body: z
      .object({
        target,
        dependents: z.array(target).max(MAX_BULK_RECORDS - 1),
        name: z.string().trim().min(1).max(120).optional(),
      })
      .strict(),
  }),
  asyncHandler(controller.restore),
);
