import { selectedTagsQuery } from "../../application/dto/selected-tags.dto";
import { validatePageRequest } from "@core/http/middlewares/validate-request.middleware";
import { Router } from "express";
import { container } from "tsyringe";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import {
  CreateTagDTOSchema,
  UpdateTagDTOSchema,
} from "@modules/contacts/application/dto/tag.dto";
import {
  PickerPageQuerySchema,
  LegacyPickerPageSchema,
  UuidParamSchema,
} from "@shared/dto/common.dto";
import { TagsController } from "../controller/tags.controller";

const tagRoutes = Router();
const controller = container.resolve(TagsController);

tagRoutes.use(authMiddleware());

tagRoutes.get(
  "/",
  validateRequest({ query: PickerPageQuerySchema.omit({ search: true }) }),
  asyncHandler(controller.list.bind(controller)),
);

tagRoutes.get(
  "/selected",
  validateRequest({ query: selectedTagsQuery }),
  asyncHandler(controller.selectedTags.bind(controller)),
);

// Before any `/:id` route.
tagRoutes.get(
  "/page",
  validatePageRequest(
    { query: PickerPageQuerySchema },
    { query: LegacyPickerPageSchema },
  ),
  asyncHandler(controller.page.bind(controller)),
);

tagRoutes.post(
  "/",
  validateRequest({ body: CreateTagDTOSchema }),
  asyncHandler(controller.create.bind(controller)),
);

tagRoutes.patch(
  "/:id",
  validateRequest({ params: UuidParamSchema, body: UpdateTagDTOSchema }),
  asyncHandler(controller.update.bind(controller)),
);

tagRoutes.delete(
  "/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(controller.delete.bind(controller)),
);

export { tagRoutes };
