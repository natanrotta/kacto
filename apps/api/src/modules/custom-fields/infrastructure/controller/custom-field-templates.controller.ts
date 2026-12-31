import { bulkKey } from "@shared/util/bulk";
import type { CustomTemplateFilters } from "@modules/custom-fields/domain/repository/custom-field-templates-repository.interface";
import { cursorList } from "@core/http/helpers/cursor-list";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import { Request, Response } from "express";
import { container } from "tsyringe";
import {
  ArchiveCustomFieldTemplateUseCase,
  CreateCustomFieldTemplateUseCase,
  DeleteCustomFieldTemplateUseCase,
  GetCustomFieldTemplateUseCase,
  ListCustomFieldTemplatesUseCase,
  StartCustomFieldRolloutUseCase,
  UpdateCustomFieldTemplateUseCase,
} from "@modules/custom-fields/application/use-case/templates";

/** The account's templates of custom fields. */
export class CustomFieldTemplatesController {
  async bulk(
    req: Request,
    res: Response,
    kind: "contact" | "deal",
  ): Promise<Response> {
    const data = await container.resolve(BulkOperations).submit(
      {
        accountId: req.auth.accountId,
        userId: req.auth.userId,
        ...bulkKey(req),
      },
      {
        type: "template",
        kind,
        templateId: req.params["id"] as string,
        action: req.body.action,
        ids: req.body.ids,
      },
    );
    return res.status(202).json({ ok: true, data });
  }

  async list(req: Request, res: Response): Promise<Response> {
    const list = container.resolve(ListCustomFieldTemplatesUseCase);
    const filters = req.query as CustomTemplateFilters;
    return cursorList(req, res, (query) =>
      list.execute(req.auth.accountId, {
        ...query,
        state: filters.state,
        fieldType: filters.fieldType,
        search: filters.search,
        include: filters.include,
      }),
    );
  }

  async get(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(GetCustomFieldTemplateUseCase)
      .execute(req.auth.accountId, id, req.auth.active?.features ?? []);
    return res.status(200).json({ ok: true, data });
  }

  async create(req: Request, res: Response): Promise<Response> {
    const data = await container
      .resolve(CreateCustomFieldTemplateUseCase)
      .execute({
        ...req.body,
        features: req.auth.active?.features ?? [],
        accountId: req.auth.accountId,
      });
    return res.status(201).json({ ok: true, data });
  }

  async update(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(UpdateCustomFieldTemplateUseCase)
      .execute({
        ...req.body,
        features: req.auth.active?.features ?? [],
        accountId: req.auth.accountId,
        userId: req.auth.userId,
        id,
      });
    return res.status(200).json({ ok: true, data });
  }

  async apply(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(StartCustomFieldRolloutUseCase)
      .execute(
        req.auth.accountId,
        id,
        req.auth.userId,
        req.auth.active?.features ?? [],
      );
    return res.status(202).json({ ok: true, data });
  }

  async archive(req: Request, res: Response): Promise<Response> {
    return this.setArchived(req, res, true);
  }

  async unarchive(req: Request, res: Response): Promise<Response> {
    return this.setArchived(req, res, false);
  }

  private async setArchived(
    req: Request,
    res: Response,
    isArchived: boolean,
  ): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(ArchiveCustomFieldTemplateUseCase)
      .execute(
        req.auth.accountId,
        id,
        isArchived,
        req.auth.active?.features ?? [],
      );
    return res.status(200).json({ ok: true, data });
  }

  async delete(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    await container
      .resolve(DeleteCustomFieldTemplateUseCase)
      .execute(req.auth.accountId, id, req.auth.active?.features ?? []);
    return res.status(204).send();
  }
}
