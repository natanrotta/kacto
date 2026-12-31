import type { JobWorkers } from "@core/provider/queue";
import { sweepTrash } from "../repository/trash-purge";

export async function startTrashJobs(queue: JobWorkers) {
  await queue.work("crm-trash-expiry", { concurrency: 1 }, sweepTrash);
  await queue.schedule("crm-trash-expiry", "* * * * *");
}
