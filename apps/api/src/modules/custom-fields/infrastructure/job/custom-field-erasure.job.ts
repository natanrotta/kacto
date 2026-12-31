import { RECOVERY_BATCH, recoverPages } from "@shared/util/recovery";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { runOrAskAgain, type JobWorkers } from "@core/provider/queue";
import { RunCustomFieldErasureUseCase } from "@modules/custom-fields/application/use-case/templates";
import type { ICustomFieldErasureQueue } from "@modules/custom-fields/domain/provider/custom-field-erasure-queue.interface";
import type { ICustomFieldTemplatesRepository } from "@modules/custom-fields/domain/repository/custom-field-templates-repository.interface";
import {
  CUSTOM_FIELD_ERASURE_QUEUE,
  type CustomFieldErasureJob,
} from "@modules/custom-fields/infrastructure/provider/job-custom-field-erasure-queue.provider";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

/** Erasures run at once in each process. */
export const ERASURE_CONCURRENCY = 2;

/** What waits when every row left is held by somebody else's write. */
export const ERASURE_HELD_RETRY_MS = 5_000;

/**
 * What the records answered to a deleted template: `custom-field-erasure`
 * erases a turn of it and asks for the next while some is left. A turn that
 * fails is asked for again a minute later, until it works: the user was told
 * the data is gone. When the process starts, the ones left halfway are asked
 * for once.
 */
export async function startCustomFieldErasureJobs(
  workers: JobWorkers,
  logger: Pick<ILoggerProvider, "error">,
): Promise<void> {
  const queue = container.resolve<ICustomFieldErasureQueue>(
    DI_TOKENS.CustomFieldErasureQueue,
  );
  const templates = container.resolve<ICustomFieldTemplatesRepository>(
    DI_TOKENS.CustomFieldTemplatesRepository,
  );
  await workers.work<CustomFieldErasureJob>(
    CUSTOM_FIELD_ERASURE_QUEUE,
    { concurrency: ERASURE_CONCURRENCY },
    ({ accountId, templateId }) =>
      runOrAskAgain(
        async () => {
          const { erased, isPending } = await container
            .resolve(RunCustomFieldErasureUseCase)
            .execute(accountId, templateId);
          if (!isPending) return;
          const runAt =
            erased > 0
              ? undefined
              : new Date(Date.now() + ERASURE_HELD_RETRY_MS);
          await queue.run(accountId, templateId, runAt);
        },
        (runAt) => queue.run(accountId, templateId, runAt),
        (error) =>
          logger.error(
            {
              job: CUSTOM_FIELD_ERASURE_QUEUE,
              templateId,
              error: error instanceof Error ? error.name : "unknown",
            },
            "a turn of the erasure of a template of custom fields failed",
          ),
      ),
  );
  const recover = async () =>
    recoverPages<{ accountId: string; id: string }>(
      RECOVERY_BATCH,
      (after) => templates.erasuresInternal(after?.id),
      ({ accountId, id }) => queue.run(accountId, id),
      1,
    );
  // A process can die after retiring the record but before scheduling it.
  // Boot alone misses future expiries when that process stays up for weeks.
  await workers.work(
    "custom-field-erasure-recover",
    { concurrency: 1 },
    recover,
  );
  await workers.schedule("custom-field-erasure-recover", "*/15 * * * *");
  await recover();
}
