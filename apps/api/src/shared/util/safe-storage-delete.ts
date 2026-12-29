import { IStorageProvider } from "@shared/provider/storage-provider.interface";
import { ILoggerProvider } from "@shared/provider/logger-provider.interface";

/** Best-effort cleanup after replacing a file or rolling back an upload. */
export async function safeStorageDelete(
  key: string,
  storageProvider: IStorageProvider,
  logger: ILoggerProvider,
  context: Record<string, unknown> = {},
): Promise<void> {
  if (!key) return;
  try {
    await storageProvider.delete(key);
  } catch (error) {
    logger.error(
      {
        service: "storage",
        error: error instanceof Error ? error.message : error,
        fileKey: key,
        ...context,
      },
      "Failed to delete file from storage",
    );
  }
}
