import { PickerPageQuerySchema } from "@shared/dto/common.dto";
import { HomeQuerySchema } from "@modules/account/application/dto/home.dto";
import { requireAccountAdmin } from "@core/http/middlewares/account-access";
import { BrandingSchema } from "@modules/account/application/dto/branding.dto";
import { Router } from "express";
import { container } from "tsyringe";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import { CreateApiTokenDTOSchema } from "@modules/account/application/dto/api-token.dto";
import { UuidParamSchema } from "@shared/dto/common.dto";
import { AccountController } from "../controller/account.controller";

const accountRoutes = Router();
const accountController = container.resolve(AccountController);

export const homeRoutes = Router();
homeRoutes.get(
  "/",
  validateRequest({ query: HomeQuerySchema }),
  asyncHandler(accountController.getHome),
);

export const brandingRoutes = Router();
brandingRoutes.get("/", asyncHandler(accountController.getBranding));
brandingRoutes.put(
  "/",
  requireAccountAdmin,
  validateRequest({ body: BrandingSchema }),
  asyncHandler(accountController.saveBranding),
);

accountRoutes.use(authMiddleware());

accountRoutes.get(
  "/api-tokens",
  validateRequest({ query: PickerPageQuerySchema.omit({ search: true }) }),
  asyncHandler(accountController.listApiTokens.bind(accountController)),
);

accountRoutes.post(
  "/api-tokens",
  validateRequest({ body: CreateApiTokenDTOSchema }),
  asyncHandler(accountController.createApiToken.bind(accountController)),
);

accountRoutes.delete(
  "/api-tokens/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(accountController.revokeApiToken.bind(accountController)),
);

export { accountRoutes };
