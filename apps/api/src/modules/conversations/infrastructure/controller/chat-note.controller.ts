import type { Request, Response } from "express";
import { container } from "tsyringe";
import { ChatNotesUseCase } from "@modules/conversations/application/use-case/chat-notes/chat-notes.use-case";
function scope(req: Request) {
  return { accountId: req.auth.accountId, chatId: req.params["id"] as string };
}
export class ChatNoteController {
  async save(req: Request, res: Response) {
    const id = req.params["noteId"] as string | undefined;
    const data = await container
      .resolve(ChatNotesUseCase)
      .save(scope(req), req.auth.userId, req.body.body, id);
    return res.status(id ? 200 : 201).json({ ok: true, data: data.toJSON() });
  }
  async remove(req: Request, res: Response) {
    await container
      .resolve(ChatNotesUseCase)
      .remove(scope(req), req.params["noteId"] as string);
    return res.status(204).send();
  }
}
