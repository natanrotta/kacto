import type {
  AssigneeDTO,
  UserAvatarRef,
  ChatDTO,
  ChatWindowSource,
  DeviceType,
  WebhookPersonDTO,
} from "@kacto/shared-types";
import { webhookPerson } from "@modules/messaging/domain/value-object/chat-identity";

/** Who answers a chat: the account's user (with its illustration) or an
 *  agent. An agent that was deleted keeps its name and colour here. */
export type ChatAssignee =
  | { type: "user"; id: string; name: string; avatarRef: UserAvatarRef }
  | { type: "agent"; id: string; key: string; name: string; color: number };

export const toAssigneeDTO = (
  assignee: ChatAssignee | null,
): AssigneeDTO | null => {
  if (!assignee) return null;
  const { id, name } = assignee;
  return assignee.type === "user"
    ? { type: "user", id, name, avatarRef: assignee.avatarRef }
    : { type: "agent", id, name, color: assignee.color };
};

export interface ChatProps {
  id: string;
  type: DeviceType;
  deviceId: string;
  /** null in an official one. */
  jid: string | null;
  /** Who the chat is with (`core/database/chat-person.ts`): read from the
   *  person's contact and its identities, a group's from the chat. */
  contactId?: string | null;
  /** Digits: the newest phone the channel gave for the person. */
  phone: string | null;
  name: string | null;
  /** Instagram only. */
  username: string | null;
  /** Who the person is for the channel (`ChatPerson`). Only the `person` of a
   *  webhook event takes them out of Kacto CRM. */
  lid?: string | null;
  bsuid?: string | null;
  igsid?: string | null;
  isGroup: boolean;
  lastMessageAt: Date | null;
  lastInboundAt: Date | null;
  unreadCount: number;
  /** null in an unofficial one, and when the person never wrote. */
  windowClosesAt: Date | null;
  /** Instagram only: why that window is open. */
  windowSource?: ChatWindowSource | null;
  /** Instagram only: the last thing the person did that opens a window. */
  windowOpenedAt?: Date | null;
  /** Absent or null: with nobody. */
  assignee?: ChatAssignee | null;
}

/** A conversation of either type, with who it is with. */
export class Chat {
  constructor(private readonly props: ChatProps) {}

  get id(): string {
    return this.props.id;
  }

  get deviceId(): string {
    return this.props.deviceId;
  }

  get jid(): string | null {
    return this.props.jid;
  }

  get contactId(): string | null {
    return this.props.contactId ?? null;
  }

  get phone(): string | null {
    return this.props.phone;
  }

  get name(): string | null {
    return this.props.name;
  }

  get igsid(): string | null {
    return this.props.igsid ?? null;
  }

  /** Who it is with, in a webhook event; null in a group. */
  get person(): WebhookPersonDTO {
    return webhookPerson({
      contactId: this.props.isGroup ? null : this.contactId,
      phone: this.phone,
      username: this.props.username,
      lid: this.props.lid ?? null,
      bsuid: this.props.bsuid ?? null,
      igsid: this.igsid,
    });
  }

  /** The other side has already written, so a message to it is an answer and
   *  not a first contact. */
  get hasWritten(): boolean {
    return this.props.isGroup || this.props.lastInboundAt !== null;
  }

  get windowClosesAt(): Date | null {
    return this.props.windowClosesAt;
  }

  get windowOpenedAt(): Date | null {
    return this.props.windowOpenedAt ?? null;
  }

  get windowSource(): ChatWindowSource | null {
    return this.props.windowSource ?? null;
  }

  get lastMessageAt(): Date | null {
    return this.props.lastMessageAt;
  }

  get assignee(): ChatAssignee | null {
    return this.props.assignee ?? null;
  }

  public toJSON(): ChatDTO {
    return {
      id: this.id,
      type: this.props.type,
      jid: this.jid,
      phone: this.phone,
      name: this.name,
      username: this.props.username,
      contactId: this.contactId,
      isGroup: this.props.isGroup,
      lastMessageAt: this.props.lastMessageAt?.toISOString() ?? null,
      lastInboundAt: this.props.lastInboundAt?.toISOString() ?? null,
      unreadCount: this.props.unreadCount,
      windowClosesAt: this.windowClosesAt?.toISOString() ?? null,
      windowSource: this.windowSource,
    };
  }
}
