import { validatePageRequest } from "@core/http/middlewares/validate-request.middleware";
import { Router } from "express";
import { requireFieldAccess } from "@core/http/middlewares/account-access";
import { container } from "tsyringe";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import {
  BulkContactsDTOSchema,
  ContactHistoryQuerySchema,
  CreateContactDTOSchema,
  ListContactsDTOSchema,
  LegacyListContactsSchema,
  UpdateContactDTOSchema,
} from "@modules/contacts/application/dto/contact.dto";
import { UuidParamSchema } from "@shared/dto/common.dto";
import { ContactsController } from "../controller/contacts.controller";

const contactRoutes = Router();
const controller = container.resolve(ContactsController);

contactRoutes.use(authMiddleware());

// A POST: the filter carries lists of ids, too long for a query string.
contactRoutes.post(
  "/list",
  validatePageRequest(
    { body: ListContactsDTOSchema },
    { body: LegacyListContactsSchema },
  ),
  requireFieldAccess,
  asyncHandler(controller.list.bind(controller)),
);

contactRoutes.post(
  "/bulk",
  validateRequest({ body: BulkContactsDTOSchema }),
  asyncHandler(controller.bulk.bind(controller)),
);

contactRoutes.post(
  "/",
  validateRequest({ body: CreateContactDTOSchema }),
  asyncHandler(controller.create.bind(controller)),
);

contactRoutes.get(
  "/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(controller.get.bind(controller)),
);

contactRoutes.get(
  "/:id/history",
  validateRequest({
    params: UuidParamSchema,
    query: ContactHistoryQuerySchema,
  }),
  asyncHandler(controller.history.bind(controller)),
);

contactRoutes.get(
  "/:id/identities",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(controller.identities.bind(controller)),
);

contactRoutes.patch(
  "/:id",
  validateRequest({ params: UuidParamSchema, body: UpdateContactDTOSchema }),
  asyncHandler(controller.update.bind(controller)),
);

contactRoutes.delete(
  "/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(controller.delete.bind(controller)),
);

export { contactRoutes };
