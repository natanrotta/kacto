import { clearRawInternal } from "./conversation-maintenance";
import { dailyActivity, responseTimes } from "./conversation-reports";
import { injectable } from "tsyringe";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";
import {
  findChat,
  findChatById,
  findChatsById,
  findChatByPhone,
  listChatsByContact,
  listChats,
} from "./chat-queries";
import {
  listInboxAssignees,
  listInbox,
  findChatPreviews,
  countUnreadChats,
  listUnanswered,
} from "./inbox-queries";
import {
  findMessage,
  findMessages,
  findMessagesForRelay,
  listMessages,
  searchMessages,
  readReceiptTargetInternal,
} from "./message-queries";
import {
  setService,
  deleteChat,
  deleteForMe,
  markChatRead,
} from "./conversation-writes";
import {
  setAssignee,
  claimChatForAgent,
  releaseAgentChats,
  countChatsByAgent,
} from "./chat-assignment";
@injectable()
export class PrismaConversationsRepository implements IConversationsRepository {
  readonly findChat = findChat;
  readonly findChatById = findChatById;
  readonly findChatsById = findChatsById;

  readonly findChatByPhone = findChatByPhone;
  readonly listChatsByContact = listChatsByContact;
  readonly listChats = listChats;
  readonly listInboxAssignees = listInboxAssignees;
  readonly listInbox = listInbox;
  readonly findChatPreviews = findChatPreviews;
  readonly countUnreadChats = countUnreadChats;
  readonly setService = setService;
  readonly deleteChat = deleteChat;
  readonly findMessage = findMessage;
  readonly findMessages = findMessages;
  readonly findMessagesForRelay = findMessagesForRelay;

  readonly listMessages = listMessages;
  readonly deleteForMe = deleteForMe;
  readonly markChatRead = markChatRead;
  readonly searchMessages = searchMessages;
  readonly setAssignee = setAssignee;
  readonly claimChatForAgent = claimChatForAgent;

  readonly releaseAgentChats = releaseAgentChats;
  readonly countChatsByAgent = countChatsByAgent;

  readonly responseTimes = responseTimes;
  readonly listUnanswered = listUnanswered;

  readonly dailyActivity = dailyActivity;

  readonly clearRawInternal = clearRawInternal;
  readonly readReceiptTargetInternal = readReceiptTargetInternal;
}
