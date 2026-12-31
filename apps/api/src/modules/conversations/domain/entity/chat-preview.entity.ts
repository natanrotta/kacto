import { chatAvatarUrl } from "@shared/util/chat-avatar-url";
import type {
  AvatarRef,
  ChatPreviewDTO,
  LastMessageDTO,
  StoredContent,
} from "@kacto/shared-types";
import { type Chat, type ChatAssignee, toAssigneeDTO } from "./chat.entity";

export interface LastMessageProps extends Omit<LastMessageDTO, "sentAt"> {
  sentAt: Date;
}

/** Enough for one line of the list. */
const TEXT_LENGTH = 120;

/** The text is cut, a contact card is only its name, and buttons or a list
 *  only say what they are. */
function cut({
  text,
  contact,
  contacts,
  interactive,
  ...content
}: StoredContent): StoredContent {
  return {
    ...content,
    // By code point: cutting an emoji in half would produce invalid text.
    ...(text === undefined
      ? {}
      : { text: [...text].slice(0, TEXT_LENGTH).join("") }),
    ...(contact?.name === undefined ? {} : { contact: { name: contact.name } }),
    ...(contacts && {
      contacts: contacts.map(({ name }) =>
        name === undefined ? {} : { name },
      ),
    }),
    ...(interactive && { interactive: { kind: interactive.kind } }),
  };
}

/** What the tabs of the inbox read, kept by whoever stores a message
 *  (`core/database/chat-activity.ts`, and the connector). */
export interface InboxState {
  serviceClosed?: boolean;
  waitingSince: Date | null;
  hasPostMessages: boolean;
}

const NO_STATE: InboxState = { waitingSince: null, hasPostMessages: false };

/** A conversation and its newest message, as the list shows them. */
export class ChatPreview {
  constructor(
    private readonly chat: Chat,
    private readonly lastMessage: LastMessageProps | null,
    /** Of the person, or of the group; null without a photo. */
    private readonly avatarKey: string | null = null,
    private readonly inbox: InboxState = NO_STATE,
    /** The contact's illustration, shown without a photo. */
    private readonly avatarRef: AvatarRef | null = null,
    private readonly latestDeal?: ChatPreviewDTO["latestDeal"],
    private readonly sector?: ChatPreviewDTO["sector"],
  ) {}

  get id(): string {
    return this.chat.id;
  }

  get deviceId(): string {
    return this.chat.deviceId;
  }

  /** Where the list goes on from: the time it is ordered by, and its id. */
  get lastMessageAt(): Date | null {
    return this.chat.lastMessageAt;
  }

  get assignee(): ChatAssignee | null {
    return this.chat.assignee;
  }

  public toJSON(): ChatPreviewDTO {
    const last = this.lastMessage;
    return {
      ...this.chat.toJSON(),
      ...(this.inbox.serviceClosed !== undefined && {
        serviceClosed: this.inbox.serviceClosed,
      }),
      deviceId: this.chat.deviceId,
      avatarUrl: this.avatarKey
        ? chatAvatarUrl(this.chat.id, this.avatarKey)
        : null,
      avatarRef: this.avatarRef,
      ...(this.sector && { sector: this.sector }),
      ...(this.latestDeal !== undefined && { latestDeal: this.latestDeal }),
      waitingSince: this.inbox.waitingSince?.toISOString() ?? null,
      hasPostMessages: this.inbox.hasPostMessages,
      assignee: toAssigneeDTO(this.chat.assignee),
      lastMessage: last && {
        ...last,
        content: last.content && cut(last.content),
        sentAt: last.sentAt.toISOString(),
      },
    };
  }
}
