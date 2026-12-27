import { container } from "tsyringe";
import type { JobWorkers } from "@core/provider/queue";
import type { FileKey } from "../../domain/repository/knowledge-repository.interface";
import {
  KNOWLEDGE_QUEUE,
  KnowledgeFilesUseCase,
} from "../../application/use-case/knowledge-files.use-case";
import { ProcessFileUseCase } from "../../application/use-case/process-file.use-case";

export async function startKnowledgeJobs(workers: JobWorkers) {
  const processFile = container.resolve(ProcessFileUseCase);
  const files = container.resolve(KnowledgeFilesUseCase);
  await workers.work<FileKey>(KNOWLEDGE_QUEUE, { concurrency: 2 }, (key) =>
    processFile.execute(key),
  );
  await workers.work("knowledge-recover", { concurrency: 1 }, () =>
    files.recover(),
  );
  await workers.schedule("knowledge-recover", "* * * * *");
}
