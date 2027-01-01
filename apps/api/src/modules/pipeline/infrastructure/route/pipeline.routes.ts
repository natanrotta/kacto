import { SalesMonthsController } from "../controller/sales-months.controller";
import { z } from "zod";
import { AssigneeQuerySchema } from "@shared/dto/common.dto";
import { validatePageRequest } from "@core/http/middlewares/validate-request.middleware";
import { Router } from "express";
import {
  requireAccountAdmin,
  requireFeature,
  requireFieldAccess,
} from "@core/http/middlewares/account-access";
import { container } from "tsyringe";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import {
  CreatePipelineGroupDTOSchema,
  UpdatePipelineGroupDTOSchema,
} from "@modules/pipeline/application/dto/pipeline-group.dto";
import {
  CreatePipelineDTOSchema,
  UpdatePipelineDTOSchema,
} from "@modules/pipeline/application/dto/pipeline.dto";
import { SavePipelineStagesDTOSchema } from "@modules/pipeline/application/dto/pipeline-stages.dto";
import {
  BulkDealsDTOSchema,
  CreateDealDTOSchema,
  CreateDealNoteDTOSchema,
  ContactDealsQuery,
  DealHistoryQuerySchema,
  DealFilterDTOSchema,
  ImportDealsDTOSchema,
  ListDealsDTOSchema,
  LegacyListDealsSchema,
  MoveDealDTOSchema,
  SetDealAssigneeDTOSchema,
  SetDealTagsDTOSchema,
  UpdateDealDTOSchema,
  UpdateDealStatusDTOSchema,
} from "@modules/pipeline/application/dto/deal.dto";
import { CreateLostReasonDTOSchema } from "@modules/pipeline/application/dto/lost-reason.dto";
import {
  SavePipelineWebhookDTOSchema,
  SetPipelineWebhookActiveDTOSchema,
  SetPipelineWebhookAssigneeDTOSchema,
  TestPipelineWebhookDTOSchema,
} from "@modules/pipeline/application/dto/pipeline-webhook.dto";
import {
  PickerPageQuerySchema,
  LegacyPickerPageSchema,
  UuidParamSchema,
} from "@shared/dto/common.dto";
import { DealsController } from "../controller/deals.controller";
import { LostReasonsController } from "../controller/lost-reasons.controller";
import { PipelineGroupsController } from "../controller/pipeline-groups.controller";
import { PipelinesController } from "../controller/pipelines.controller";
import { PipelineWebhooksController } from "../controller/pipeline-webhooks.controller";

const pipelineRoutes = Router();
const groups = container.resolve(PipelineGroupsController);
const pipelines = container.resolve(PipelinesController);
const deals = container.resolve(DealsController);
const lostReasons = container.resolve(LostReasonsController);
const webhooks = container.resolve(PipelineWebhooksController);

pipelineRoutes.use(authMiddleware());

pipelineRoutes.get(
  "/groups",
  validateRequest({ query: PickerPageQuerySchema }),
  asyncHandler(groups.list.bind(groups)),
);
pipelineRoutes.post(
  "/groups",
  validateRequest({ body: CreatePipelineGroupDTOSchema }),
  asyncHandler(groups.create.bind(groups)),
);
pipelineRoutes.patch(
  "/groups/:id",
  validateRequest({
    params: UuidParamSchema,
    body: UpdatePipelineGroupDTOSchema,
  }),
  asyncHandler(groups.update.bind(groups)),
);
pipelineRoutes.delete(
  "/groups/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(groups.delete.bind(groups)),
);

pipelineRoutes.post(
  "/pipelines",
  validateRequest({ body: CreatePipelineDTOSchema }),
  asyncHandler(pipelines.create.bind(pipelines)),
);
pipelineRoutes.get(
  "/pipelines/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(pipelines.get.bind(pipelines)),
);
pipelineRoutes.patch(
  "/pipelines/:id",
  validateRequest({ params: UuidParamSchema, body: UpdatePipelineDTOSchema }),
  asyncHandler(pipelines.update.bind(pipelines)),
);
pipelineRoutes.put(
  "/pipelines/:id/stages",
  validateRequest({
    params: UuidParamSchema,
    body: SavePipelineStagesDTOSchema,
  }),
  asyncHandler(pipelines.saveStages.bind(pipelines)),
);
pipelineRoutes.get(
  "/pipelines/:id/retirement",
  requireAccountAdmin,
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(pipelines.retirement.bind(pipelines)),
);
pipelineRoutes.delete(
  "/pipelines/:id",
  requireAccountAdmin,
  validateRequest({
    params: UuidParamSchema,
    query: z
      .object({
        revision: z.string().regex(/^[0-9a-f]{64}$/),
        destination: z.string().uuid().optional(),
      })
      .strict(),
  }),
  asyncHandler(pipelines.delete.bind(pipelines)),
);

const months = new SalesMonthsController();
pipelineRoutes.get(
  "/sales/months",
  requireAccountAdmin,
  asyncHandler(months.read),
);
pipelineRoutes.post(
  "/sales/months",
  requireAccountAdmin,
  validateRequest({
    body: z
      .object({
        effectiveMonth: z
          .string()
          .regex(/^20\d{2}-(0[1-9]|1[012])$/)
          .optional(),
        zone: z
          .string()
          .max(80)
          .regex(/^(UTC|[a-zA-Z_]+(\/[a-zA-Z0-9_+-]+)+)$/),
      })
      .strict(),
  }),
  asyncHandler(months.configure),
);
pipelineRoutes.post(
  "/sales/adjustments",
  requireAccountAdmin,
  validateRequest({
    body: z
      .object({
        period: z.string().regex(/^20\d{2}-(0[1-9]|1[012])$/),
        key: z.string().uuid(),
        quantity: z.number().int().min(-1000).max(1000),
        cents: z.number().int().safe(),
        reason: z.string().trim().min(3).max(120),
      })
      .strict()
      .refine((v) => !!(v.quantity || v.cents)),
  }),
  asyncHandler(months.adjust),
);
const linkParams = z.object({
  id: z.string().uuid(),
  chatId: z.string().uuid(),
});
pipelineRoutes.get(
  "/deals/:id/timeline/:chatId",
  requireFeature("INBOX"),
  requireFeature("CONTACTS"),
  validateRequest({ params: linkParams }),
  asyncHandler(deals.timeline.bind(deals)),
);
pipelineRoutes.put(
  "/deals/:id/timeline/:chatId",
  requireFeature("INBOX"),
  requireFeature("CONTACTS"),
  validateRequest({
    params: linkParams,
    body: z.object({ linked: z.boolean() }).strict(),
  }),
  asyncHandler(deals.timeline.bind(deals)),
);
// POST for the lists, like `/contacts/list`: the filter carries lists of ids.
pipelineRoutes.post(
  "/pipelines/:id/board",
  validateRequest({ params: UuidParamSchema, body: DealFilterDTOSchema }),
  requireFieldAccess,
  asyncHandler(deals.board.bind(deals)),
);
pipelineRoutes.post(
  "/pipelines/:id/deals/bulk",
  validateRequest({ params: UuidParamSchema, body: BulkDealsDTOSchema }),
  asyncHandler(deals.bulk.bind(deals)),
);
pipelineRoutes.post(
  "/pipelines/:id/deals/list",
  validatePageRequest(
    { params: UuidParamSchema, body: ListDealsDTOSchema },
    { body: LegacyListDealsSchema },
  ),
  requireFieldAccess,
  asyncHandler(deals.list.bind(deals)),
);
pipelineRoutes.post(
  "/pipelines/:id/deals",
  validateRequest({ params: UuidParamSchema, body: CreateDealDTOSchema }),
  asyncHandler(deals.create.bind(deals)),
);
pipelineRoutes.post(
  "/pipelines/:id/deals/import",
  validateRequest({ params: UuidParamSchema, body: ImportDealsDTOSchema }),
  asyncHandler(deals.import.bind(deals)),
);
pipelineRoutes.get(
  "/pipelines/:id/webhooks",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(webhooks.list.bind(webhooks)),
);
pipelineRoutes.post(
  "/pipelines/:id/webhooks",
  validateRequest({
    params: UuidParamSchema,
    body: SavePipelineWebhookDTOSchema,
  }),
  asyncHandler(webhooks.create.bind(webhooks)),
);
pipelineRoutes.put(
  "/webhooks/:id",
  validateRequest({
    params: UuidParamSchema,
    body: SavePipelineWebhookDTOSchema,
  }),
  asyncHandler(webhooks.update.bind(webhooks)),
);
pipelineRoutes.patch(
  "/webhooks/:id/active",
  validateRequest({
    params: UuidParamSchema,
    body: SetPipelineWebhookActiveDTOSchema,
  }),
  asyncHandler(webhooks.setActive.bind(webhooks)),
);
pipelineRoutes.get(
  "/webhooks/assignees",
  validateRequest({ query: AssigneeQuerySchema }),
  asyncHandler(webhooks.listAssignees.bind(webhooks)),
);
pipelineRoutes.put(
  "/webhooks/:id/assignee",
  validateRequest({
    params: UuidParamSchema,
    body: SetPipelineWebhookAssigneeDTOSchema,
  }),
  asyncHandler(webhooks.setAssignee.bind(webhooks)),
);
pipelineRoutes.post(
  "/webhooks/:id/test",
  validateRequest({
    params: UuidParamSchema,
    body: TestPipelineWebhookDTOSchema,
  }),
  asyncHandler(webhooks.test.bind(webhooks)),
);
pipelineRoutes.delete(
  "/webhooks/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(webhooks.delete.bind(webhooks)),
);
pipelineRoutes.get(
  "/lost-reasons",
  validatePageRequest(
    { query: PickerPageQuerySchema },
    { query: LegacyPickerPageSchema },
  ),
  asyncHandler(lostReasons.list.bind(lostReasons)),
);
pipelineRoutes.post(
  "/lost-reasons",
  validateRequest({ body: CreateLostReasonDTOSchema }),
  asyncHandler(lostReasons.create.bind(lostReasons)),
);
pipelineRoutes.get(
  "/contacts/:id/deals",
  validateRequest({ params: UuidParamSchema, query: ContactDealsQuery }),
  asyncHandler(deals.listOfContact.bind(deals)),
);
pipelineRoutes.get(
  "/deals/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(deals.get.bind(deals)),
);
pipelineRoutes.patch(
  "/deals/:id",
  validateRequest({ params: UuidParamSchema, body: UpdateDealDTOSchema }),
  asyncHandler(deals.update.bind(deals)),
);
pipelineRoutes.patch(
  "/deals/:id/status",
  validateRequest({ params: UuidParamSchema, body: UpdateDealStatusDTOSchema }),
  asyncHandler(deals.updateStatus.bind(deals)),
);
pipelineRoutes.patch(
  "/deals/:id/move",
  validateRequest({ params: UuidParamSchema, body: MoveDealDTOSchema }),
  asyncHandler(deals.move.bind(deals)),
);
pipelineRoutes.put(
  "/deals/:id/tags",
  validateRequest({ params: UuidParamSchema, body: SetDealTagsDTOSchema }),
  asyncHandler(deals.setTags.bind(deals)),
);
pipelineRoutes.put(
  "/deals/:id/assignee",
  validateRequest({ params: UuidParamSchema, body: SetDealAssigneeDTOSchema }),
  asyncHandler(deals.setAssignee.bind(deals)),
);
pipelineRoutes.get(
  "/deals/:id/history",
  validateRequest({ params: UuidParamSchema, query: DealHistoryQuerySchema }),
  asyncHandler(deals.history.bind(deals)),
);
pipelineRoutes.post(
  "/deals/:id/notes",
  validateRequest({ params: UuidParamSchema, body: CreateDealNoteDTOSchema }),
  asyncHandler(deals.addNote.bind(deals)),
);
pipelineRoutes.delete(
  "/deals/:id",
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(deals.delete.bind(deals)),
);

export { pipelineRoutes };
