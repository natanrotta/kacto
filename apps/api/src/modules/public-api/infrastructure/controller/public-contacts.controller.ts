import { bulkKey } from "@shared/util/bulk";
import { cursorList } from "@core/http/helpers/cursor-list";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import {
  checkImportTags,
  contactInput,
  visibleTags,
} from "@modules/contacts/domain/value-object/contact-access";
import type { Request, Response } from "express";
import { container } from "tsyringe";
import type {
  ImportContactsDTO,
  ListContactsDTO,
  TagContactsDTO,
} from "@modules/contacts/application/dto/contact.dto";
import { ListContactsUseCase } from "@modules/contacts/application/use-case/contacts";
import { ListTagsUseCase } from "@modules/contacts/application/use-case/tags";
import { requireAccess } from "../middleware/api-token-auth.middleware";

/** `/api/v1/contacts` and `/api/v1/tags`: the account's contacts. */
export class PublicContactsController {
  async import(req: Request, res: Response): Promise<Response> {
    const { accountId, tokenId } = requireAccess(req);
    const { contacts } = req.body as ImportContactsDTO;
    checkImportTags(contacts, req.apiAuth?.features);
    const data = await container
      .resolve(BulkOperations)
      .importContacts({ accountId, tokenId, ...bulkKey(req) }, contacts);
    return res.status(202).json({ ok: true, data });
  }

  async operation(req: Request, res: Response) {
    const { accountId, tokenId } = requireAccess(req);
    const data = await container
      .resolve(BulkOperations)
      .get({ accountId, tokenId }, req.params["id"] as string);
    return res.json({ ok: true, data });
  }

  async list(req: Request, res: Response): Promise<Response> {
    const { accountId } = requireAccess(req);
    const features = req.apiAuth?.features;
    const reader = features && { features };
    const page = await container.resolve(ListContactsUseCase).execute({
      ...contactInput(req.body as ListContactsDTO, reader),
      accountId,
    });
    const data = { ...page, contacts: visibleTags(page.contacts, reader) };
    return res.status(200).json({ ok: true, data });
  }

  async tag(req: Request, res: Response): Promise<Response> {
    const { accountId, tokenId } = requireAccess(req);
    const data = await container
      .resolve(BulkOperations)
      .submit(
        { accountId, tokenId, ...bulkKey(req) },
        { type: "contacts", input: req.body as TagContactsDTO },
      );
    return res.status(202).json({ ok: true, data });
  }

  async listTags(req: Request, res: Response): Promise<Response> {
    const { accountId } = requireAccess(req);
    const tags = container.resolve(ListTagsUseCase);
    return cursorList(req, res, (query) =>
      tags.execute(accountId, undefined, query),
    );
  }
}
