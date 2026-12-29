import type { AnyDevice } from "@modules/devices/domain/entity/official-device.entity";
import { RECOVERY_BATCH } from "@shared/util/recovery";
import { inject, injectable } from "tsyringe";
import type {
  DeviceEventPayloads,
  PlatformFeature,
  WaitingSettings,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IAgentsRepository } from "@modules/ai-actions/domain/repository/agents-repository.interface";
import type { IDevicesRepository } from "@modules/devices/domain/repository/devices-repository.interface";
import type {
  IRepliesRepository,
  UnannouncedSummary,
} from "@modules/replies/domain/repository/replies-repository.interface";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

const MINUTE_MS = 60_000;
/** After it connects, WhatsApp still delivers what happened meanwhile, such as
 *  the answers the owner typed on the phone. */
const SETTLE_MS = MINUTE_MS;
/** Without one of them, no agent has a queue, or reads about chats there. */
const QUEUE_MODULES: PlatformFeature[] = ["AI_ACTIONS", "MCP", "INBOX"];

/**
 * Calls once for many chats. An agent that listens is told in its own queue of
 * the ones it has; the URL of the device is called for the rest, but the ones
 * of a member, who sees them in the dashboard. A device that cannot send waits:
 * its answers could not leave, and what it knows may be out of date.
 */
@injectable()
export class AnnounceWaitingChatsUseCase {
  constructor(
    @inject(DI_TOKENS.DevicesRepository)
    private readonly devicesRepository: IDevicesRepository,
    @inject(DI_TOKENS.RepliesRepository)
    private readonly replies: IRepliesRepository,
    @inject(DI_TOKENS.AgentsRepository)
    private readonly agents: IAgentsRepository,
    @inject(DI_TOKENS.LoggerProvider)
    private readonly logger: ILoggerProvider,
  ) {}

  async execute(): Promise<void> {
    const connectedBefore = new Date(Date.now() - SETTLE_MS);
    let after: string | undefined;
    for (;;) {
      const devices = await this.devicesRepository.listWaitingInternal(
        connectedBefore,
        after,
      );
      if (!devices.length) return;
      await this.announcePage(devices);
      if (devices.length < RECOVERY_BATCH) return;
      after = devices.at(-1)?.id;
    }
  }

  private async announcePage(devices: AnyDevice[]): Promise<void> {
    const accountIds = [...new Set(devices.map(({ accountId }) => accountId))];
    const now = new Date();
    const listeners = new Map<string, string[]>();
    let after: string | undefined;
    for (;;) {
      const page = await this.agents.listTakingWorkInternal(
        accountIds,
        QUEUE_MODULES,
        after,
      );
      for (const agent of page) {
        if (!agent.isWokenBy("chats.waiting", now)) continue;
        const ids = listeners.get(agent.accountId) ?? [];
        ids.push(agent.id);
        listeners.set(agent.accountId, ids);
      }
      if (page.length < RECOVERY_BATCH) break;
      after = page.at(-1)?.id;
    }
    for (const device of devices) {
      const { id, accountId, type, waitingSince: since, waiting } = device;
      if (!since) continue;
      try {
        await this.replies.announce(
          id,
          { type, since, now },
          listeners.get(accountId) ?? [],
          (summary) => decide(summary, waiting, now),
        );
      } catch (error) {
        // One device must not stop the others.
        this.logger.error(
          {
            deviceId: id,
            error: error instanceof Error ? error.name : "unknown",
          },
          "could not check the chats that wait for an answer",
        );
      }
    }
  }
}

function decide(
  { chats, waitingSince }: UnannouncedSummary,
  { maxChats, maxWaitMinutes }: WaitingSettings,
  now: Date,
): DeviceEventPayloads["chats.waiting"] | null {
  const waited = now.getTime() - waitingSince.getTime();
  const reason =
    chats >= maxChats
      ? "chat_limit"
      : waited >= maxWaitMinutes * MINUTE_MS
        ? "wait_time"
        : null;
  return reason && { reason, chats, waitingSince: waitingSince.toISOString() };
}
