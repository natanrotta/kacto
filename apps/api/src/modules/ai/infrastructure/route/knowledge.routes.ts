import { Router, type RequestHandler } from "express";
import { z } from "zod";
import multer from "multer";
import { KNOWLEDGE_MAX_BYTES } from "@pingo/shared-types";
import { asyncHandler, validateRequest } from "@core/http/middlewares";
import { PickerPageQuerySchema, UuidParamSchema } from "@shared/dto/common.dto";
import { BadRequestError, ErrorCodes, ForbiddenError } from "@shared/error";
import { KnowledgeController } from "../controller/knowledge.controller";

const read = multer({
  storage: multer.memoryStorage(),
  // Busboy signals the limit at equality. Allow the last valid byte.
  limits: { fileSize: KNOWLEDGE_MAX_BYTES + 1, files: 1, fields: 0 },
}).single("file") as unknown as RequestHandler;
const upload: RequestHandler = (req, res, next) =>
  read(req, res, (error?: unknown) => {
    if (error)
      return next(
        new BadRequestError(
          "Invalid upload",
          undefined,
          error instanceof multer.MulterError &&
            error.code === "LIMIT_FILE_SIZE"
            ? ErrorCodes.FILE_TOO_LARGE
            : ErrorCodes.FILE_INVALID_TYPE,
        ),
      );
    next();
  });

const controller = new KnowledgeController();
const validate = validateRequest({ params: UuidParamSchema });
export const knowledgeRoutes = Router();
// Every active member can test questions. Only admins manage originals.
knowledgeRoutes.post(
  "/search",
  validateRequest({
    body: z
      .object({
        query: z
          .string()
          .trim()
          .min(1)
          .max(500)
          .refine((value) => !value.includes("\0")),
      })
      .strict(),
  }),
  asyncHandler(controller.search),
);
knowledgeRoutes.use((req, _res, next) =>
  req.auth.active?.role === "ADMIN" ? next() : next(new ForbiddenError()),
);
knowledgeRoutes.get(
  "/",
  validateRequest({
    query: z
      .object({
        page: z.coerce.number().int().min(1).max(1000000).default(1),
        search: PickerPageQuerySchema.shape.search,
      })
      .strict(),
  }),
  asyncHandler(controller.list),
);
knowledgeRoutes.post("/", upload, asyncHandler(controller.save));
knowledgeRoutes.get("/:id", validate, asyncHandler(controller.download));
knowledgeRoutes.put("/:id", validate, upload, asyncHandler(controller.save));
knowledgeRoutes.delete("/:id", validate, asyncHandler(controller.remove));
knowledgeRoutes.post("/:id/retry", validate, asyncHandler(controller.retry));
