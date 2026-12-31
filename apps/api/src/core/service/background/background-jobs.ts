import { startSalesClosing } from "@modules/pipeline/infrastructure/job/monthly-closing.job";
import { startTemplateImportJobs } from "@modules/whatsapp-official/infrastructure/job/template-import.job";
import { startChatHistoryJobs } from "@modules/conversations/infrastructure/job/chat-history.job";
import { startTrashJobs } from "@modules/account/infrastructure/job/trash.job";
import { startMailJobs } from "./mail-jobs";
import { startInboxJobs } from "./event-inbox-jobs";
import { startBulkJobs } from "@modules/bulk/infrastructure/worker/bulk-worker";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { logger } from "@core/http/logger";
import { PgBossJobQueue } from "@core/provider/queue";
import { startContactImportJobs } from "@modules/contacts/infrastructure/job/contact-imports.job";
import { startMediaJobs } from "@modules/conversations/infrastructure/job/media.job";
import { startScheduledMessageJobs } from "@modules/conversations/infrastructure/job/scheduled-messages.job";
import { startCustomFieldErasureJobs } from "@modules/custom-fields/infrastructure/job/custom-field-erasure.job";
import { startCustomFieldRolloutJobs } from "@modules/custom-fields/infrastructure/job/custom-field-rollout.job";
import type { HistorySyncTracker } from "@modules/devices/application/service/history-sync-tracker.service";
import { startDeviceProfileJobs } from "@modules/devices/infrastructure/job/device-profile.job";
import { startEmailSendJobs } from "@modules/email-marketing/infrastructure/job/email-sends.job";
import { startActionNoticeJobs } from "@modules/ai-actions/infrastructure/job/action-notice.job";
import { startActionWebhookJobs } from "@modules/ai-actions/infrastructure/job/action-webhook.job";
import { startAgentWorkJobs } from "@modules/ai-actions/infrastructure/job/agent-works.job";
import { startKnowledgeJobs } from "@modules/ai/infrastructure/job/knowledge.job";
import { startAiActionJobs } from "@modules/ai-actions/infrastructure/job/ai-actions.job";
import type { IDeviceEventsListener } from "@modules/events/domain/provider/device-events-listener.interface";
import { startReplyJobs } from "@modules/replies/infrastructure/job/replies.job";
import { startAccountEventJobs } from "@modules/webhooks/infrastructure/job/account-events.job";
import { startWebhookJobs } from "@modules/webhooks/infrastructure/job/webhook.job";
import { ErrorCodes } from "@shared/error/error-codes";
import { runDailyTasks } from "./daily";

/**
 * Starts the background work of this process and returns how to stop it, which
 * waits for what is running. The work is jobs on a queue in Postgres
 * (pg-boss): each is asked for by what changes it (a campaign started, a new
 * event of a device, a person's request) or by its time (a schedule, a retry),
 * and runs once in whichever process takes it, so it is safe with several
 * processes and a restart loses nothing. Periodic sweeps cover deferred events, webhooks, the
 * waiting chats, what is left of the accounts' events and what time changes in
 * the actions and in the queues of the agents (every minute),
 * and the daily tasks. A queue that
 * does not start is fatal: the process exits, to be started again.
 */
export function startBackgroundJobs(
  onReady: () => void = () => {},
): () => Promise<void> {
  const queue = container.resolve(PgBossJobQueue);

  const stopListening: Array<() => void> = [];
  let stopBulk: (() => Promise<void>) | undefined;
  const started = (async () => {
    // Recover the last due UTC slot on startup and after worker downtime.
    await queue.work("maintenance-daily", { concurrency: 1 }, async () => {
      await runDailyTasks(logger, new Date(), true);
    });
    await queue.schedule("maintenance-daily", "0 * * * *");
    await queue.enqueue("maintenance-daily", {}, { key: "maintenance-daily" });
    await startMailJobs(queue);
    await startTemplateImportJobs(queue);
    await startEmailSendJobs(queue, logger);
    await startInboxJobs(queue);
    stopListening.push(await startWebhookJobs(queue, logger));
    stopListening.push(await startAccountEventJobs(queue, logger));
    stopListening.push(await startMediaJobs(queue, logger));
    await startScheduledMessageJobs(queue, logger);
    await startDeviceProfileJobs(queue, logger);
    await startReplyJobs(queue);
    await startChatHistoryJobs(queue);
    stopBulk = await startBulkJobs(queue, logger);
    await startContactImportJobs(queue, logger);
    await startTrashJobs(queue);
    await startSalesClosing(queue);
    await startCustomFieldRolloutJobs(queue, logger);
    await startCustomFieldErasureJobs(queue, logger);
    await startKnowledgeJobs(queue);
    await startAiActionJobs(queue, logger);
    await startActionWebhookJobs(queue, logger);
    await startAgentWorkJobs(queue, logger);
    // Ações da IA cannot know the events' listener (it would close a cycle):
    // it is handed how to subscribe.
    const events = container.resolve<IDeviceEventsListener>(
      DI_TOKENS.DeviceEventsListener,
    );
    stopListening.push(
      await startActionNoticeJobs(queue, logger, (listener, onListening) =>
        events.subscribe(listener, onListening),
      ),
    );
    onReady();
  })();
  // Unhandled on purpose: the graceful shutdown takes it as fatal.
  void started.then(() => undefined);
  return async () => {
    // A "sync now" takes minutes: it stops before its next chat.
    await container
      .resolve<HistorySyncTracker>(DI_TOKENS.HistorySyncTracker)
      .stopAll(ErrorCodes.HISTORY_SYNC_UNAVAILABLE, new Date());
    await started.catch(() => undefined);
    for (const stop of stopListening) stop();

    await stopBulk?.();
    await queue.stop();
  };
}
