import { MergeContactsUseCase } from "../../application/use-case/contacts/merge-contacts.use-case";
import { bulkKey } from "@shared/util/bulk";
import { cursorResponse } from "@core/http/page-response";
import { ContactAvatarsUseCase } from "@modules/contacts/application/use-case/contacts/contact-avatars.use-case";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import { Request, Response } from "express";
import { container } from "tsyringe";
import {
  contactInput,
  contactHistory,
} from "../../domain/value-object/contact-access";
import { ContactProjection } from "../../application/service/contact-projection";
import type {
  AccountHistoryDTO,
  ApiSuccessResponse,
  ContactIdentitiesDTO,
} from "@kacto/shared-types";
import type { ContactHistoryQuery } from "@modules/contacts/application/dto/contact.dto";
import { userOrigin } from "@modules/activity/domain/value-object/actor";
import {
  CreateContactUseCase,
  DeleteContactUseCase,
  GetContactHistoryUseCase,
  GetContactIdentitiesUseCase,
  GetContactUseCase,
  ListContactsUseCase,
  UpdateContactUseCase,
} from "@modules/contacts/application/use-case/contacts";

function projection({ auth }: Request) {
  return new ContactProjection(
    auth.accountId,
    auth.active,
    container.resolve(ContactAvatarsUseCase),
  );
}
/** The account's contacts, in the dashboard. */
export class ContactsController {
  async recoverMessages(req: Request, res: Response) {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(MergeContactsUseCase)
      .recover(req.auth, id);
    return res
      .status(200)
      .json({ ok: true, data } satisfies ApiSuccessResponse<number>);
  }
  async mergePreview(req: Request, res: Response) {
    const data = await container
      .resolve(MergeContactsUseCase)
      .preview(req.auth, req.body);
    return res.json({ ok: true, data });
  }
  async merge(req: Request, res: Response) {
    await container.resolve(MergeContactsUseCase).confirm(req.auth, req.body);
    return res.status(204).send();
  }
  async list(req: Request, res: Response): Promise<Response> {
    const data = await container.resolve(ListContactsUseCase).execute({
      ...contactInput(req.body, req.auth.active),
      accountId: req.auth.accountId,
      searchOfficialPhone:
        !!req.auth.active?.features.includes("INBOX") &&
        contactHistory(req.auth.active).channels.includes("WHATSAPP_OFFICIAL"),
    });
    return cursorResponse(
      req,
      res,
      { ...data, contacts: await projection(req).many(data.contacts) },
      "contacts",
    );
  }

  async get(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container
      .resolve(GetContactUseCase)
      .execute(req.auth.accountId, id);
    return res
      .status(200)
      .json({ ok: true, data: await projection(req).one(data) });
  }

  async history(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const seat = req.auth.active;
    const data = await container.resolve(GetContactHistoryUseCase).execute({
      ...(req.query as ContactHistoryQuery),
      accountId: req.auth.accountId,
      contactId: id,
      ...contactHistory(seat),
    });
    return res.status(200).json({
      ok: true,
      data,
    } satisfies ApiSuccessResponse<AccountHistoryDTO>);
  }

  async identities(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container.resolve(GetContactIdentitiesUseCase).execute({
      accountId: req.auth.accountId,
      contactId: id,
      channels: contactHistory(req.auth.active).channels,
      inbox: req.auth.active?.features.includes("INBOX"),
    });
    return res.status(200).json({
      ok: true,
      data,
    } satisfies ApiSuccessResponse<ContactIdentitiesDTO>);
  }

  async create(req: Request, res: Response): Promise<Response> {
    const data = await container.resolve(CreateContactUseCase).execute({
      ...contactInput(req.body, req.auth.active),
      accountId: req.auth.accountId,
      origin: userOrigin(req.auth.userId),
    });
    return res
      .status(201)
      .json({ ok: true, data: await projection(req).one(data) });
  }

  async update(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    const data = await container.resolve(UpdateContactUseCase).execute({
      ...contactInput(req.body, req.auth.active),
      accountId: req.auth.accountId,
      id,
      origin: userOrigin(req.auth.userId),
    });
    return res
      .status(200)
      .json({ ok: true, data: await projection(req).one(data) });
  }

  async delete(req: Request, res: Response): Promise<Response> {
    const { id } = req.params as { id: string };
    await container
      .resolve(DeleteContactUseCase)
      .execute(req.auth.accountId, id, userOrigin(req.auth.userId));
    return res.status(204).send();
  }

  async bulk(req: Request, res: Response): Promise<Response> {
    const data = await container.resolve(BulkOperations).submit(
      {
        accountId: req.auth.accountId,
        userId: req.auth.userId,
        ...bulkKey(req),
      },
      { type: "contacts", input: contactInput(req.body, req.auth.active) },
    );
    return res.status(202).json({ ok: true, data });
  }
}
