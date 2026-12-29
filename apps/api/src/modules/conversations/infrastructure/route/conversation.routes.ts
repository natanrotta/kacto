import { AssigneeQuerySchema } from "@shared/dto/common.dto";
import { validatePageRequest } from "@core/http/middlewares/validate-request.middleware";
import { Router } from "express";
import { container } from "tsyringe";
import { z } from "zod";
import {
  asyncHandler,
  authMiddleware,
  validateRequest,
} from "@core/http/middlewares";
import {
  DeleteChatMessageQuerySchema,
  LegacyChatPreviewsSchema,
  LegacyInboxSearchSchema,
  LegacyChatMessagesSchema,
  DashboardInboxPageSchema,
  ListChatMessagesDTOSchema,
  MarkChatReadDTOSchema,
  ReactChatMessageDTOSchema,
  SearchInboxMessagesDTOSchema,
  SetChatAssigneeDTOSchema,
  StartChatDTOSchema,
} from "@modules/conversations/application/dto/conversation.dto";
import {
  CreateScheduledMessageDTOSchema,
  UpdateScheduledMessageDTOSchema,
} from "@modules/conversations/application/dto/scheduled-message.dto";
import { PickerPageQuerySchema, UuidParamSchema } from "@shared/dto/common.dto";
import { ConversationController } from "../controller/conversation.controller";
import { MediaController } from "../controller/media.controller";
import { ScheduledMessageController } from "../controller/scheduled-message.controller";

import { QuickTextController } from "../controller/quick-text.controller";
import { QuickTextSchema } from "@modules/conversations/application/dto/quick-text.dto";
import { CHAT_NOTE_MAX_LENGTH } from "@kacto/shared-types";
import { ChatNoteController } from "../controller/chat-note.controller";
const notes = new ChatNoteController();
const quick = new QuickTextController();
const conversationRoutes = Router();
const controller = container.resolve(ConversationController);
const media = new MediaController();
const scheduled = new ScheduledMessageController();

// The reads are POSTs so that chat ids and names stay out of the URLs (see
// conversation.dto.ts).
const guard = authMiddleware();

conversationRoutes.post(
  "/chats/list",
  guard,
  validatePageRequest(
    { body: DashboardInboxPageSchema },
    { body: LegacyChatPreviewsSchema },
  ),
  asyncHandler(controller.listChats.bind(controller)),
);

conversationRoutes.get(
  "/chats/assignees",
  guard,
  validateRequest({ query: AssigneeQuerySchema }),
  asyncHandler(controller.assignees.bind(controller)),
);

conversationRoutes.get(
  "/chats/summary",
  guard,
  asyncHandler(controller.summary.bind(controller)),
);

conversationRoutes.post(
  "/chats/messages/search",
  guard,
  validatePageRequest(
    { body: SearchInboxMessagesDTOSchema },
    { body: LegacyInboxSearchSchema },
  ),
  asyncHandler(controller.searchMessages.bind(controller)),
);

conversationRoutes.post(
  "/chats",
  guard,
  validateRequest({ body: StartChatDTOSchema }),
  asyncHandler(controller.startChat.bind(controller)),
);

// After the static paths of `/chats`. Its id is no phone: it may be in the URL.
conversationRoutes.delete(
  "/chats/:id",
  guard,
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(controller.deleteChat.bind(controller)),
);

conversationRoutes.put(
  "/chats/:id/assignee",
  guard,
  validateRequest({ params: UuidParamSchema, body: SetChatAssigneeDTOSchema }),
  asyncHandler(controller.setAssignee.bind(controller)),
);

const noteBody = z
  .object({ body: z.string().trim().min(1).max(CHAT_NOTE_MAX_LENGTH) })
  .strict();
const noteParams = z.object({
  id: z.string().uuid(),
  noteId: z.string().uuid(),
});
conversationRoutes.get(
  "/chats/:id/notes",
  guard,
  validateRequest({
    params: UuidParamSchema,
    query: PickerPageQuerySchema.omit({ search: true }),
  }),
  asyncHandler(notes.list.bind(notes)),
);
conversationRoutes.post(
  "/chats/:id/notes",
  guard,
  validateRequest({ params: UuidParamSchema, body: noteBody }),
  asyncHandler(notes.save.bind(notes)),
);
conversationRoutes.put(
  "/chats/:id/notes/:noteId",
  guard,
  validateRequest({ params: noteParams, body: noteBody }),
  asyncHandler(notes.save.bind(notes)),
);
conversationRoutes.delete(
  "/chats/:id/notes/:noteId",
  guard,
  validateRequest({ params: noteParams }),
  asyncHandler(notes.remove.bind(notes)),
);

conversationRoutes.post(
  "/quick-texts/list",
  guard,
  validateRequest({ body: PickerPageQuerySchema }),
  asyncHandler(quick.list.bind(quick)),
);
conversationRoutes.post(
  "/quick-texts",
  guard,
  validateRequest({ body: QuickTextSchema }),
  asyncHandler(quick.save.bind(quick)),
);
conversationRoutes.put(
  "/quick-texts/:id",
  guard,
  validateRequest({ params: UuidParamSchema, body: QuickTextSchema }),
  asyncHandler(quick.save.bind(quick)),
);
conversationRoutes.delete(
  "/quick-texts/:id",
  guard,
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(quick.remove.bind(quick)),
);

conversationRoutes.get(
  "/scheduled-messages",
  guard,
  validateRequest({ query: PickerPageQuerySchema.omit({ search: true }) }),
  asyncHandler(scheduled.listAccount.bind(scheduled)),
);

// The messages a person schedules for a chat ("Agendar mensagem").
conversationRoutes.post(
  "/chats/:id/scheduled-messages",
  guard,
  validateRequest({
    params: UuidParamSchema,
    body: CreateScheduledMessageDTOSchema,
  }),
  asyncHandler(scheduled.create.bind(scheduled)),
);

conversationRoutes.get(
  "/chats/:id/scheduled-messages",
  guard,
  validateRequest({
    params: UuidParamSchema,
    query: PickerPageQuerySchema.omit({ search: true }),
  }),
  asyncHandler(scheduled.list.bind(scheduled)),
);

conversationRoutes.patch(
  "/scheduled-messages/:id",
  guard,
  validateRequest({
    params: UuidParamSchema,
    body: UpdateScheduledMessageDTOSchema,
  }),
  asyncHandler(scheduled.update.bind(scheduled)),
);

conversationRoutes.delete(
  "/scheduled-messages/:id",
  guard,
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(scheduled.cancel.bind(scheduled)),
);

conversationRoutes.post(
  "/devices/:id/chats/messages",
  guard,
  validatePageRequest(
    { params: UuidParamSchema, body: ListChatMessagesDTOSchema },
    { body: LegacyChatMessagesSchema },
  ),
  asyncHandler(controller.listMessages.bind(controller)),
);

conversationRoutes.post(
  "/devices/:id/chats/read",
  guard,
  validateRequest({ params: UuidParamSchema, body: MarkChatReadDTOSchema }),
  asyncHandler(controller.markRead.bind(controller)),
);

const messageParams = UuidParamSchema.extend({ messageId: z.string().uuid() });

conversationRoutes.post(
  "/devices/:id/chats/messages/:messageId/reactions",
  guard,
  validateRequest({ params: messageParams, body: ReactChatMessageDTOSchema }),
  asyncHandler(controller.react.bind(controller)),
);

conversationRoutes.delete(
  "/devices/:id/chats/messages/:messageId",
  guard,
  validateRequest({
    params: messageParams,
    query: DeleteChatMessageQuerySchema,
  }),
  asyncHandler(controller.deleteMessage.bind(controller)),
);

// The file of a message, and the photo of a chat, of the session's account. A
// stored one redirects to a link of the storage that expires in minutes, so an
// <img> or <video> can point here.
conversationRoutes.get(
  "/media/avatars/:chatId",
  guard,
  validateRequest({ params: z.object({ chatId: z.string().uuid() }) }),
  asyncHandler(media.avatar.bind(media)),
);

conversationRoutes.get(
  "/media/:id",
  guard,
  validateRequest({ params: UuidParamSchema }),
  asyncHandler(media.read.bind(media)),
);

export { conversationRoutes };
