import { Router } from "express";
import { z } from "zod";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
  userRateLimit,
} from "@core/http/middlewares";
import { PlatformController } from "../controller/platform.controller";
const controller = new PlatformController();
export const platformRoutes = Router();
platformRoutes.use(authMiddleware(), userRateLimit);
const keys = z.array(z.string()).max(100);
const params = z.object({ id: z.string().uuid() });
platformRoutes.post(
  "/:id/preview",
  validateRequest({ params, body: z.object({ keys: keys.optional() }) }),
  asyncHandler(controller.preview),
);
platformRoutes.put(
  "/:id",
  validateRequest({
    params,
    body: z.object({
      keys,
      version: z.number().int().nonnegative(),
      confirmed: z.boolean(),
    }),
  }),
  asyncHandler(controller.commit),
);
