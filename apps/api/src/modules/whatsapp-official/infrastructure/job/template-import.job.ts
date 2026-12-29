import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { JobWorkers } from "@core/provider/queue";
import {
  TEMPLATE_QUEUE,
  type TemplateImportService,
} from "../../application/service/template-import.service";
export function startTemplateImportJobs(queue: JobWorkers) {
  return queue.work<{ officialAccountId: string }>(
    TEMPLATE_QUEUE,
    { concurrency: 2 },
    ({ officialAccountId }) =>
      container
        .resolve<TemplateImportService>(DI_TOKENS.TemplateImportService)
        .importQueued(officialAccountId),
  );
}
