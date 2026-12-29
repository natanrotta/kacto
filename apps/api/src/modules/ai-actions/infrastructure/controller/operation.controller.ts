import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { OPERATION_OPTIONS } from "@pingo/shared-types";
import { wantsPage } from "@core/http/page-response";
import type { Request, Response } from "express";
import { ManageOperationUseCase } from "@modules/ai-actions/application/use-case/operations/manage-operation.use-case";
import { container } from "tsyringe";
export async function operationController(req: Request, res: Response) {
  const { userId, accountId, active } = req.auth;
  const useCase = container.resolve(ManageOperationUseCase);
  const access = { userId, accountId, features: active!.features };
  if (req.body.action === "get" && !wantsPage(req, res)) {
    const data = await useCase.legacyEditor(access, req.body);
    res.status(200).type("json");
    await pipeline(Readable.from(legacyJson(data)), res);
    return res;
  }
  const data = await useCase.execute(access, req.body);
  return res.status(200).json({ ok: true, data });
}

/** Older editors expect every choice in the view. Only the first window
 * and the field currently being streamed stay in memory. */
export async function* legacyJson({
  view,
  pages,
}: Awaited<ReturnType<ManageOperationUseCase["legacyEditor"]>>) {
  const rest = { ...view, options: undefined };
  yield '{"ok":true,"data":' +
    JSON.stringify(rest).slice(0, -1) +
    ',"options":{';
  let separator = "";
  for (const field of OPERATION_OPTIONS) {
    yield separator + JSON.stringify(field) + ":[";
    let comma = "";
    for await (const rows of pages(field)) {
      yield comma + JSON.stringify(rows).slice(1, -1);
      comma = ",";
    }
    yield "]";
    separator = ",";
  }
  yield "}}}";
}
