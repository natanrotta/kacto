import { ListSelectedTagsUseCase } from "../../application/use-case/tags/list-selected-tags.use-case";
import { cursorList } from "@core/http/helpers/cursor-list";
import { PAGE_MEDIA_TYPE } from "@pingo/shared-types";
import { legacyPosition, cursorResponse } from "@core/http/page-response";
import { Request, Response } from "express";
import { container } from "tsyringe";
import {
  CreateTagUseCase,
  DeleteTagUseCase,
  ListTagPageUseCase,
  ListTagsUseCase,
  UpdateTagUseCase,
} from "@modules/contacts/application/use-case/tags";
import type { PickerPageQuery } from "@shared/dto/common.dto";

/** The account's tags, to put on contacts. */
export class TagsController {
  async selectedTags(req: Request, res: Response) {
    const data = await container
      .resolve(ListSelectedTagsUseCase)
      .execute(req.auth.accountId, String(req.query["ids"]));
    return res.status(200).json({ ok: true, data });
  }
  async list(req: Request, res: Response): Promise<Response> {
    const tags = container.resolve(ListTagsUseCase);
    return cursorList(req, res, (query) =>
      tags.execute(req.auth.accountId, req.auth.active, query),
    );
  }

  /** A page by label, for a picker. */
  async page(req: Request, res: Response): Promise<Response> {
    const data = await container.resolve(ListTagPageUseCase).execute({
      ...(req.query as unknown as PickerPageQuery),
      ...legacyPosition(req),
      reader: req.auth.active,
      includeCount: req.headers?.accept !== PAGE_MEDIA_TYPE,
      accountId: req.auth.accountId,
    });
    return cursorResponse(req, res, data, "tags");
  }

  async create(req: Request, res: Response): Promise<Response> {
    const data = await container
      .resolve(CreateTagUseCase)
      .execute({ ...req.body, accountId: req.auth.accountId });
    return res.status(201).json({ ok: true, data });
  }

  async update(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(UpdateTagUseCase)
      .execute({ ...req.body, accountId: req.auth.accountId, id });
    return res.status(200).json({ ok: true, data });
  }

  async delete(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    await container.resolve(DeleteTagUseCase).execute(req.auth.accountId, id);
    return res.status(204).send();
  }
}
