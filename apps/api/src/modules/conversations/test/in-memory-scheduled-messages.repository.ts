import type {
  AccountScheduleWindow,
  ScheduleWindow,
  OpenSummary,
} from "@modules/conversations/domain/repository/scheduled-messages-repository.interface";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import {
  ScheduledMessage,
  type ScheduledMessageProps,
} from "@modules/conversations/domain/entity/scheduled-message.entity";
import type {
  CreateScheduledMessageData,
  IScheduledMessagesRepository,
  ScheduledMessageClaim,
  ScheduledMessageOutcome,
  UpdateScheduledMessageData,
  UpdateScheduledMessageResult,
} from "@modules/conversations/domain/repository/scheduled-messages-repository.interface";
import { makeScheduledMessageProps } from "./scheduled-message.factory";

/** In-memory scheduled messages for specs, with the rules of the real one:
 *  the cap, the lease of a send, and what may still change. */
export class InMemoryScheduledMessagesRepository implements IScheduledMessagesRepository {
  private readonly rows: ScheduledMessageProps[] = [];
  /** Who canceled each, as the event tells it (`null`: not told). */
  readonly canceled: { id: string; origin: ChangeOrigin | null }[] = [];
  /** What the database refuses at its time: a seat, a module. */
  refused: string | null = null;

  /** A row as it is, whatever its state. */
  add(overrides: Partial<ScheduledMessageProps> = {}): ScheduledMessage {
    const row = makeScheduledMessageProps(overrides);
    this.rows.push(row);
    return new ScheduledMessage({ ...row });
  }

  /** The row now, for a spec to look at. */
  read(id: string): ScheduledMessageProps | undefined {
    const row = this.rows.find((candidate) => candidate.id === id);
    return row && { ...row };
  }

  private waiting(accountId: string, chatId: string, exceptId?: string) {
    return this.rows.filter(
      (row) =>
        row.accountId === accountId &&
        row.chatId === chatId &&
        row.status === "SCHEDULED" &&
        row.id !== exceptId,
    ).length;
  }

  private isBeingSent(row: ScheduledMessageProps, now: Date): boolean {
    return new ScheduledMessage(row).busyUntil(now) !== null;
  }

  async create(
    data: CreateScheduledMessageData,
    maxPerChat: number,
  ): Promise<ScheduledMessage | null> {
    if (this.waiting(data.accountId, data.chatId) >= maxPerChat) return null;
    const { author, accountId, chatId, deviceId } = data;
    return this.add({
      accountId,
      chatId,
      deviceId,
      body: data.body,
      scheduledAt: data.scheduledAt,
      cancelOnReply: data.cancelOnReply,
      author:
        author.type === "agent"
          ? { type: "agent", id: author.agentId, name: "SDR", color: 0 }
          : { type: "user", id: author.userId, name: "Bia" },
    });
  }

  async findById(
    accountId: string,
    id: string,
  ): Promise<ScheduledMessage | null> {
    const row = this.rows.find(
      (candidate) => candidate.id === id && candidate.accountId === accountId,
    );
    return row ? new ScheduledMessage({ ...row }) : null;
  }

  async openSummary(accountId: string, chatId: string): Promise<OpenSummary> {
    const rows = this.rows.filter(
      (row) => row.accountId === accountId && row.chatId === chatId,
    );
    const waiting = rows
      .filter((row) => row.status === "SCHEDULED")
      .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
    return {
      waiting: waiting.length,
      failed: rows.filter((row) => row.status === "FAILED").length,
      nextAt: waiting[0]?.scheduledAt.toISOString() ?? null,
    };
  }
  async listOpenByAccount(
    accountId: string,
    deviceIds: readonly string[] | undefined,
    window: AccountScheduleWindow,
  ) {
    return this.openRows(accountId, window)
      .filter(
        (row) =>
          (!window.from || row.scheduledAt >= window.from) &&
          (!window.to || row.scheduledAt <= window.to) &&
          (!window.search ||
            [row.body, "Test"].some((text) =>
              text.toLowerCase().includes(window.search!.toLowerCase()),
            )),
      )
      .filter((row) => !deviceIds || deviceIds.includes(row.deviceId))
      .slice(0, window.take)
      .map((row) => ({
        message: new ScheduledMessage({ ...row }),
        chatName: null,
        deviceName: "Test",
        channel: "WHATSAPP" as const,
      }));
  }
  async listOpenByChat(
    accountId: string,
    chatId: string,
    window: ScheduleWindow = { take: 21 },
  ): Promise<ScheduledMessage[]> {
    return this.openRows(accountId, window)
      .filter((row) => row.chatId === chatId)
      .slice(0, window.take)
      .map((row) => new ScheduledMessage({ ...row }));
  }
  private openRows(accountId: string, { after, waitingOnly }: ScheduleWindow) {
    return this.rows
      .filter(
        (row) =>
          row.accountId === accountId &&
          (row.status === "SCHEDULED" ||
            (!waitingOnly &&
              (row.status === "FAILED" || row.status === "PAUSED"))) &&
          (!after ||
            row.scheduledAt > after.at ||
            (row.scheduledAt.getTime() === after.at.getTime() &&
              row.id > after.id)),
      )
      .sort(
        (a, b) =>
          a.scheduledAt.getTime() - b.scheduledAt.getTime() ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
  }

  async listWaitingByAgent(
    accountId: string,
    agentId: string,
    limit: number,
  ): Promise<ScheduledMessage[]> {
    return this.rows
      .map((row) => new ScheduledMessage({ ...row }))
      .filter(
        (row) =>
          row.accountId === accountId &&
          row.status === "SCHEDULED" &&
          row.isOfAgent(agentId),
      )
      .sort((a, b) => +a.scheduledAt - +b.scheduledAt)
      .slice(0, limit);
  }

  async update(
    accountId: string,
    id: string,
    data: UpdateScheduledMessageData,
    maxPerChat: number,
    now: Date,
  ): Promise<UpdateScheduledMessageResult> {
    const row = this.rows.find(
      (candidate) => candidate.id === id && candidate.accountId === accountId,
    );
    if (!row) return "not_found";
    if (this.waiting(accountId, row.chatId, id) >= maxPerChat) {
      return "limit_reached";
    }
    const isOpen =
      row.status === "SCHEDULED" ||
      row.status === "FAILED" ||
      row.status === "PAUSED";
    if (!isOpen || this.isBeingSent(row, now)) return "not_editable";
    Object.assign(row, {
      ...(data.body !== undefined && { body: data.body }),
      ...(data.scheduledAt !== undefined && { scheduledAt: data.scheduledAt }),
      ...(data.cancelOnReply !== undefined && {
        cancelOnReply: data.cancelOnReply,
      }),
      status: "SCHEDULED",
      error: null,
      claimedAt: null,
      updatedAt: now,
    });
    return new ScheduledMessage({ ...row });
  }

  async cancel(
    accountId: string,
    id: string,
    now: Date,
    origin: ChangeOrigin | null,
  ): Promise<boolean> {
    const row = this.rows.find(
      (candidate) => candidate.id === id && candidate.accountId === accountId,
    );
    if (!row) return false;
    const isOpen =
      row.status === "SCHEDULED" ||
      row.status === "FAILED" ||
      row.status === "PAUSED";
    if (!isOpen || this.isBeingSent(row, now)) return false;
    if (row.status === "SCHEDULED") this.canceled.push({ id, origin });
    Object.assign(row, { status: "CANCELED", error: null, claimedAt: null });
    return true;
  }

  async claimDueInternal(
    id: string,
    scheduledAt: Date,
    now: Date,
  ): Promise<ScheduledMessageClaim> {
    const row = this.rows.find(
      (candidate) =>
        candidate.id === id &&
        candidate.status === "SCHEDULED" &&
        candidate.scheduledAt.getTime() === scheduledAt.getTime(),
    );
    if (!row) return null;
    const busyUntil = new ScheduledMessage(row).busyUntil(now);
    if (busyUntil) return { busyUntil };
    if (this.refused) {
      Object.assign(row, { status: "FAILED", error: this.refused });
      return { refused: this.refused };
    }
    row.claimedAt = now;
    return { message: new ScheduledMessage({ ...row }) };
  }

  async settleInternal(
    id: string,
    claimedAt: Date,
    outcome: ScheduledMessageOutcome,
  ): Promise<void> {
    const row = this.rows.find(
      (candidate) =>
        candidate.id === id &&
        candidate.status === "SCHEDULED" &&
        candidate.claimedAt?.getTime() === claimedAt.getTime(),
    );
    if (!row) return;
    Object.assign(row, {
      status: outcome.status,
      messageId: outcome.status === "SENT" ? outcome.messageId : null,
      error: outcome.status === "FAILED" ? outcome.error : null,
      claimedAt: null,
    });
  }

  async pendingInternal(
    limit: number,
    after?: { id: string; scheduledAt: Date },
  ): Promise<{ accountId: string; id: string; scheduledAt: Date }[]> {
    return this.rows
      .filter((row) => row.status === "SCHEDULED")
      .filter(
        (row) =>
          !after ||
          row.scheduledAt > after.scheduledAt ||
          (+row.scheduledAt === +after.scheduledAt && row.id > after.id),
      )
      .sort(
        (a, b) => +a.scheduledAt - +b.scheduledAt || a.id.localeCompare(b.id),
      )
      .slice(0, limit)
      .map(({ accountId, id, scheduledAt }) => ({
        accountId,
        id,
        scheduledAt,
      }));
  }
}
