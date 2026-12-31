import { numberedResponse } from "@core/http/page-response";
import { PAGE_SIZE } from "@kacto/shared-types";
import type { Request, Response } from "express";
import { container } from "tsyringe";
import { BadRequestError, ErrorCodes } from "@shared/error";
import { KnowledgeFilesUseCase } from "../../application/use-case/knowledge-files.use-case";

const key = (req: Request) => ({
  accountId: req.auth.accountId,
  id: req.params["id"] as string,
});

export class KnowledgeController {
  async search(req: Request, res: Response) {
    const { query } = req.body as { query: string };
    const data = await container
      .resolve(KnowledgeFilesUseCase)
      .search(req.auth.accountId, query);
    res.set("Cache-Control", "private, no-store").json({ ok: true, data });
  }

  async list(req: Request, res: Response) {
    const data = await container
      .resolve(KnowledgeFilesUseCase)
      .list(
        req.auth.accountId,
        Number(req.query["page"] ?? 1),
        req.query["search"] as string | undefined,
        Number(req.query["limit"] ?? PAGE_SIZE),
      );
    numberedResponse(req, res, data);
  }

  async save(req: Request, res: Response) {
    if (!req.file)
      throw new BadRequestError(
        "File required",
        undefined,
        ErrorCodes.FILE_REQUIRED,
      );
    const { originalname, mimetype, buffer } = req.file;
    const { accountId, id } = key(req);
    const data = await container.resolve(KnowledgeFilesUseCase).save(
      accountId,
      {
        name: Buffer.from(originalname, "latin1").toString("utf8"),
        mime: mimetype,
        bytes: buffer,
      },
      id,
    );
    res.status(id ? 200 : 201).json({ ok: true, data });
  }

  async download(req: Request, res: Response) {
    const { name, bytes } = await container
      .resolve(KnowledgeFilesUseCase)
      .download(key(req));
    res
      .set("Cache-Control", "private, no-store")
      .attachment(name)
      .type("application/octet-stream")
      .send(bytes);
  }

  async remove(req: Request, res: Response) {
    await container.resolve(KnowledgeFilesUseCase).remove(key(req));
    res.status(204).send();
  }

  async retry(req: Request, res: Response) {
    await container.resolve(KnowledgeFilesUseCase).retry(key(req));
    res.status(204).send();
  }
}
