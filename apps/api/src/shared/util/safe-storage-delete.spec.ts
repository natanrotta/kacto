import { mockLoggerProvider, mockStorageProvider } from "@test/mocks";
import { safeStorageDelete } from "./safe-storage-delete";

describe("safeStorageDelete", () => {
  it("skips an empty key", async () => {
    const storage = mockStorageProvider();
    await safeStorageDelete("", storage, mockLoggerProvider());
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it("logs a failure with the key and context without failing the caller", async () => {
    const storage = mockStorageProvider();
    const logger = mockLoggerProvider();
    storage.delete.mockRejectedValue(new Error("unavailable"));
    await safeStorageDelete("avatars/a/d/photo", storage, logger, {
      deviceId: "d",
    });
    expect(storage.delete).toHaveBeenCalledWith("avatars/a/d/photo");
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        fileKey: "avatars/a/d/photo",
        deviceId: "d",
        error: "unavailable",
      }),
      "Failed to delete file from storage",
    );
  });
});
