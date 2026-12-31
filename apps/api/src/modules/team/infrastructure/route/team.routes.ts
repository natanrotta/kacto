import { PickerPageQuerySchema } from "@shared/dto/common.dto";
import { Router } from "express";
import { z } from "zod";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
  userRateLimit,
} from "@core/http/middlewares";
import {
  activeAccount,
  requireAccountAdmin,
} from "@core/http/middlewares/account-access";
import { TeamController } from "../controller/team.controller";
const controller = new TeamController();
export const teamRoutes = Router();
teamRoutes.use(authMiddleware(), userRateLimit);
const body = z.object({ token: z.string().regex(/^[\w-]{43}$/) });
teamRoutes.post(
  "/preview",
  validateRequest({ body }),
  asyncHandler(controller.preview),
);
teamRoutes.post(
  "/accept",
  validateRequest({ body }),
  asyncHandler(controller.accept),
);
teamRoutes.use(activeAccount, requireAccountAdmin);
const cursor = z.union([z.string().uuid(), z.literal("end")]).optional();
const teamPage = z
  .object({
    limit: PickerPageQuerySchema.shape.limit.optional(),
    member: cursor,
    invitation: cursor,
    search: PickerPageQuerySchema.shape.search,
  })
  .strict();
teamRoutes.post(
  "/list",
  validateRequest({ body: teamPage }),
  asyncHandler(controller.list),
);
teamRoutes.get(
  "/",
  validateRequest({ query: teamPage }),
  asyncHandler(controller.list),
);
teamRoutes.post(
  "/invitations",
  validateRequest({
    body: z.object({
      email: z.string().trim().toLowerCase().email().max(254),
      role: z.enum(["USER", "ADMIN"]).default("USER"),
      features: z.array(z.string()).max(64).default([]),
    }),
  }),
  asyncHandler(controller.invite),
);
teamRoutes.delete(
  "/invitations/:id",
  validateRequest({ params: z.object({ id: z.string().uuid() }) }),
  asyncHandler(controller.revoke),
);
teamRoutes.post(
  "/members/:id",
  validateRequest({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({
      action: z.enum(["TRANSFER", "UPDATE", "REMOVE"]),
      role: z.enum(["ADMIN", "USER"]).default("USER"),
      features: z.array(z.string()).max(64).default([]),
    }),
  }),
  asyncHandler(controller.change),
);
