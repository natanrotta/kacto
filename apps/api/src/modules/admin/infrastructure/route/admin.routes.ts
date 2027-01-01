import { Router } from "express";
import {
  asyncHandler,
  supportAuthMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import {
  supportResendLimit,
  supportSignInLimit,
  supportVerifyLimit,
} from "@core/http/middlewares/auth-rate-limit.middleware";
import {
  AdminGoogleSignInSchema,
  SupportChallengeSchema,
  SupportVerifySchema,
} from "../../application/dto/admin-auth.dto";
import { AdminAuthController } from "../controller/admin-auth.controller";

/**
 * The admin panel's sign-in (`/api/admin/auth`). Mounted before the dashboard's
 * session guard: none of it reads a dashboard session. The three sign-in steps
 * are public and IP-limited; the rest sits behind `supportAuthMiddleware()`.
 */
export const adminRoutes = Router();
const controller = new AdminAuthController();

adminRoutes.post(
  "/auth/google",
  supportSignInLimit,
  validateRequest({ body: AdminGoogleSignInSchema }),
  asyncHandler(controller.googleSignIn.bind(controller)),
);
adminRoutes.post(
  "/auth/pin/verify",
  supportVerifyLimit,
  validateRequest({ body: SupportVerifySchema }),
  asyncHandler(controller.verifyPin.bind(controller)),
);
adminRoutes.post(
  "/auth/pin/resend",
  supportResendLimit,
  validateRequest({ body: SupportChallengeSchema }),
  asyncHandler(controller.resendPin.bind(controller)),
);
adminRoutes.get(
  "/auth/me",
  supportAuthMiddleware(),
  asyncHandler(controller.me.bind(controller)),
);
adminRoutes.post(
  "/auth/sign-out",
  supportAuthMiddleware(),
  asyncHandler(controller.signOut.bind(controller)),
);
