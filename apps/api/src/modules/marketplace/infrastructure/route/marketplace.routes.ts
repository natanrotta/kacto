import { Router } from "express";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import {
  ApplyMarketplaceModelDTOSchema,
  MarketplaceModelParamSchema,
} from "@modules/marketplace/application/dto/marketplace.dto";
import { MarketplaceController } from "../controller/marketplace.controller";

const marketplaceRoutes = Router();
const controller = new MarketplaceController();

marketplaceRoutes.use(authMiddleware());

marketplaceRoutes.get(
  "/models",
  asyncHandler(controller.list.bind(controller)),
);

marketplaceRoutes.get(
  "/models/:key",
  validateRequest({ params: MarketplaceModelParamSchema }),
  asyncHandler(controller.get.bind(controller)),
);

marketplaceRoutes.post(
  "/models/:key/apply",
  validateRequest({
    params: MarketplaceModelParamSchema,
    body: ApplyMarketplaceModelDTOSchema,
  }),
  asyncHandler(controller.apply.bind(controller)),
);

marketplaceRoutes.delete(
  "/models/:key/installation",
  validateRequest({ params: MarketplaceModelParamSchema }),
  asyncHandler(controller.uninstall.bind(controller)),
);

export { marketplaceRoutes };
