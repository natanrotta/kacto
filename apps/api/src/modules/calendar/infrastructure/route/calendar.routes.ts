import { Router } from "express";
import {
  publicRateLimit,
  validateRequest,
  asyncHandler,
} from "@core/http/middlewares";
import { UuidParamSchema } from "@shared/dto/common.dto";
import {
  PanelListSchema,
  MembersSchema,
  SettingsSchema,
  CheckSchema,
  AvailabilitySchema,
  EventSchema,
  DeleteEventSchema,
  ConfirmationSchema,
} from "../../application/dto/calendar.dto";
import { CalendarController } from "../controller/calendar.controller";

const controller = new CalendarController();
export const calendarPublicRoutes = Router();
calendarPublicRoutes.post(
  "/confirm",
  publicRateLimit,
  validateRequest({ body: ConfirmationSchema }),
  asyncHandler(controller.confirm),
);
export const calendarRoutes = Router();
calendarRoutes.get(
  "/members",
  validateRequest({ query: MembersSchema }),
  asyncHandler(controller.members),
);
calendarRoutes.get("/settings", asyncHandler(controller.settings));
calendarRoutes.put(
  "/settings",
  validateRequest({ body: SettingsSchema }),
  asyncHandler(controller.configure),
);
calendarRoutes.post(
  "/list",
  validateRequest({ body: PanelListSchema }),
  asyncHandler(controller.list),
);
calendarRoutes.post(
  "/availability",
  validateRequest({ body: AvailabilitySchema }),
  asyncHandler(controller.availability),
);
calendarRoutes.post(
  "/check",
  validateRequest({ body: CheckSchema }),
  asyncHandler(controller.check),
);
calendarRoutes.post(
  "/events",
  validateRequest({ body: EventSchema }),
  asyncHandler(controller.save),
);
calendarRoutes.put(
  "/events/:id",
  validateRequest({ params: UuidParamSchema, body: EventSchema }),
  asyncHandler(controller.save),
);
calendarRoutes.post(
  "/events/:id/delete",
  validateRequest({ params: UuidParamSchema, body: DeleteEventSchema }),
  asyncHandler(controller.remove),
);
