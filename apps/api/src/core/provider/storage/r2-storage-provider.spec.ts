import "reflect-metadata";
import { Readable } from "node:stream";

const { mockSend, mockGetSignedUrl } = vi.hoisted(() => ({
  mockSend: vi.fn(),
  mockGetSignedUrl: vi.fn(),
}));

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: vi.fn(() => ({ send: mockSend })),
  PutObjectCommand: vi.fn((input: object) => ({
    __type: "PutObjectCommand",
    ...input,
  })),
  DeleteObjectCommand: vi.fn((input: object) => ({
    __type: "DeleteObjectCommand",
    ...input,
  })),
  GetObjectCommand: vi.fn((input: object) => ({
    __type: "GetObjectCommand",
    ...input,
  })),
  HeadBucketCommand: vi.fn((input: object) => ({
    __type: "HeadBucketCommand",
    ...input,
  })),
  CopyObjectCommand: vi.fn((input: object) => ({
    __type: "CopyObjectCommand",
    ...input,
  })),
  HeadObjectCommand: vi.fn((input: object) => ({
    __type: "HeadObjectCommand",
    ...input,
  })),
  ListObjectsV2Command: vi.fn((input: object) => ({
    __type: "ListObjectsV2Command",
    ...input,
  })),
  DeleteObjectsCommand: vi.fn((input: object) => ({
    __type: "DeleteObjectsCommand",
    ...input,
  })),
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: mockGetSignedUrl,
}));

vi.mock("@core/http/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("../../config", () => ({
  env: {
    R2_BUCKET: "test-bucket",
    R2_ACCOUNT_ID: "a".repeat(32),
    R2_ACCESS_KEY_ID: "test-key",
    R2_SECRET_ACCESS_KEY: "test-secret",
  },
}));

import { S3Client } from "@aws-sdk/client-s3";
import { R2StorageProvider } from "./r2-storage-provider";
import { InternalError } from "@shared/error";
import { env } from "../../config";
import { logger } from "@core/http/logger";

const mutableEnv = env as unknown as {
  R2_BUCKET: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
};

describe("R2StorageProvider", () => {
  let sut: R2StorageProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    mutableEnv.R2_BUCKET = "test-bucket";
    mutableEnv.R2_ACCESS_KEY_ID = "test-key";
    mutableEnv.R2_SECRET_ACCESS_KEY = "test-secret";
    sut = new R2StorageProvider();
  });

  it("uses only the account R2 endpoint and the configured credentials", () => {
    expect(S3Client).toHaveBeenCalledWith({
      endpoint: `https://${"a".repeat(32)}.r2.cloudflarestorage.com`,
      region: "auto",
      forcePathStyle: true,
      credentials: { accessKeyId: "test-key", secretAccessKey: "test-secret" },
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  });

  it("never falls back to ambient credentials when storage is disabled", async () => {
    mutableEnv.R2_SECRET_ACCESS_KEY = "";
    vi.clearAllMocks();
    const disabled = new R2StorageProvider();
    expect(disabled.isConfigured()).toBe(false);
    await expect(disabled.getSignedUrl("photo")).rejects.toThrow(InternalError);
    expect(S3Client).not.toHaveBeenCalled();
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });

  describe("upload", () => {
    it("stores the bytes by key without returning a public URL", async () => {
      mockSend.mockResolvedValue({});

      const result = await sut.upload(
        Buffer.from("data"),
        "uploads/file.jpg",
        "image/jpeg",
      );

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          Bucket: "test-bucket",
          Key: "uploads/file.jpg",
          ContentType: "image/jpeg",
        }),
      );
      expect(result).toBeUndefined();
    });

    it("should throw InternalError on R2 failure", async () => {
      mockSend.mockRejectedValue(new Error("R2 error"));

      await expect(
        sut.upload(Buffer.from("data"), "key", "image/png"),
      ).rejects.toThrow(InternalError);
    });
  });

  describe("uploadStream", () => {
    it("sends the stream with its length, without buffering it", async () => {
      mockSend.mockResolvedValueOnce({});
      const body = Readable.from([Buffer.from("abc")]);

      await sut.uploadStream(body, "uploads/a/b", "image/png", 3);

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          __type: "PutObjectCommand",
          Bucket: "test-bucket",
          Key: "uploads/a/b",
          Body: body,
          ContentType: "image/png",
          ContentLength: 3,
        }),
      );
    });

    it("throws InternalError on R2 failure", async () => {
      mockSend.mockRejectedValueOnce(new Error("R2 down"));

      await expect(
        sut.uploadStream(Readable.from([]), "k", "image/png", 1),
      ).rejects.toThrow(InternalError);
    });
  });

  describe("copy", () => {
    it("copies inside the bucket, with the source key encoded", async () => {
      mockSend.mockResolvedValueOnce({});

      await sut.copy("uploads/acc/a b+c", "media/acc/dev/m1");

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          __type: "CopyObjectCommand",
          Bucket: "test-bucket",
          CopySource: "test-bucket/uploads/acc/a%20b%2Bc",
          Key: "media/acc/dev/m1",
        }),
      );
    });

    it("throws InternalError on R2 failure", async () => {
      mockSend.mockRejectedValueOnce(new Error("R2 down"));

      await expect(sut.copy("a", "b")).rejects.toThrow(InternalError);
    });
  });

  describe("delete", () => {
    it("should send DeleteObjectCommand", async () => {
      mockSend.mockResolvedValue({});

      await sut.delete("uploads/file.jpg");

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          Bucket: "test-bucket",
          Key: "uploads/file.jpg",
        }),
      );
    });

    it("should throw InternalError on R2 failure", async () => {
      mockSend.mockRejectedValue(new Error("R2 error"));

      await expect(sut.delete("key")).rejects.toThrow(InternalError);
    });
  });

  describe("stat", () => {
    it("says the type, the size and the date of a file", async () => {
      const modifiedAt = new Date("2026-12-01T10:00:00Z");
      mockSend.mockResolvedValueOnce({
        ContentType: "image/png",
        ContentLength: 42,
        LastModified: modifiedAt,
      });

      await expect(sut.stat("uploads/acc/u1")).resolves.toEqual({
        mimeType: "image/png",
        sizeBytes: 42,
        modifiedAt,
      });
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          __type: "HeadObjectCommand",
          Bucket: "test-bucket",
          Key: "uploads/acc/u1",
        }),
      );
    });

    it("answers null for a file that is not there", async () => {
      mockSend.mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } });

      await expect(sut.stat("uploads/acc/none")).resolves.toBeNull();
    });

    it("throws InternalError on any other failure", async () => {
      mockSend.mockRejectedValueOnce(new Error("R2 down"));

      await expect(sut.stat("k")).rejects.toThrow(InternalError);
    });
  });

  describe("deletePrefix", () => {
    it("deletes every page of a folder", async () => {
      mockSend
        .mockResolvedValueOnce({ Contents: [{ Key: "media/a/d/1" }] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ Contents: [{ Key: "media/a/d/2" }] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ Contents: [] });

      await expect(sut.deletePrefix("media/a/d/")).resolves.toBe(2);
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          __type: "ListObjectsV2Command",
          Prefix: "media/a/d/",
        }),
      );
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          __type: "DeleteObjectsCommand",
          Delete: { Objects: [{ Key: "media/a/d/1" }], Quiet: true },
        }),
      );
    });

    it("refuses what is not a folder", async () => {
      await expect(sut.deletePrefix("media/a/d")).rejects.toThrow(
        InternalError,
      );
      await expect(sut.deletePrefix("/")).rejects.toThrow(InternalError);
      expect(mockSend).not.toHaveBeenCalled();
    });

    it("stops when a file cannot be deleted", async () => {
      mockSend
        .mockResolvedValueOnce({ Contents: [{ Key: "media/a/d/1" }] })
        .mockResolvedValueOnce({ Errors: [{ Key: "media/a/d/1" }] });

      await expect(sut.deletePrefix("media/a/d/")).rejects.toThrow(
        InternalError,
      );
    });
  });

  describe("getSignedUrl", () => {
    it("should call the presigner and return signed URL", async () => {
      mockGetSignedUrl.mockResolvedValue("https://signed-url.com/file");

      const url = await sut.getSignedUrl("uploads/file.jpg");

      expect(url).toBe("https://signed-url.com/file");
      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          Bucket: "test-bucket",
          Key: "uploads/file.jpg",
        }),
        { expiresIn: 3600 },
      );
    });

    it("signs the private cache policy for a versioned photo", async () => {
      await sut.getSignedUrl("photo", 300, {
        disposition: "inline",
        privateMaxAgeSeconds: 300,
      });
      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          ResponseCacheControl: "private, max-age=300",
        }),
        { expiresIn: 300 },
      );
    });

    it("makes a download of an untrusted type, with its name", async () => {
      mockGetSignedUrl.mockResolvedValue("https://signed-url.com/file");

      await sut.getSignedUrl("key", 300, {
        disposition: "attachment",
        fileName: "orçamento 1.pdf",
        contentType: "application/octet-stream",
      });

      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          ResponseContentDisposition:
            "attachment; filename*=UTF-8''or%C3%A7amento%201.pdf",
          ResponseContentType: "application/octet-stream",
        }),
        { expiresIn: 300 },
      );
    });

    it("knows when it has a bucket and credentials", () => {
      expect(sut.isConfigured()).toBe(true);
    });

    it("should accept custom expiry", async () => {
      mockGetSignedUrl.mockResolvedValue("https://signed-url.com/file");

      await sut.getSignedUrl("key", 600);

      expect(mockGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        {
          expiresIn: 600,
        },
      );
    });
  });

  describe("checkHealth", () => {
    it("returns configured+reachable when HeadBucket succeeds", async () => {
      mockSend.mockResolvedValue({});

      const result = await sut.checkHealth();

      expect(result).toEqual({ configured: true, reachable: true });
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          __type: "HeadBucketCommand",
          Bucket: "test-bucket",
        }),
        expect.objectContaining({ abortSignal: expect.anything() }),
      );
    });

    it("returns configured+unreachable (never throws) when HeadBucket fails", async () => {
      mockSend.mockRejectedValue(new Error("timeout"));

      const result = await sut.checkHealth();

      expect(result).toEqual({ configured: true, reachable: false });
      expect(logger.warn).toHaveBeenCalled();
    });

    it("returns not configured (no probe) when the bucket is unset", async () => {
      mutableEnv.R2_BUCKET = "";
      const result = await new R2StorageProvider().checkHealth();

      expect(result).toEqual({ configured: false, reachable: false });
      expect(mockSend).not.toHaveBeenCalled();
    });
  });

  describe("getDownloadStream", () => {
    it("returns the R2 response body as a readable stream", async () => {
      const fakeStream = { on: vi.fn(), pipe: vi.fn() };
      mockSend.mockResolvedValue({ Body: fakeStream });

      const result = await sut.getDownloadStream("media/acc-1/device/file");

      expect(result).toBe(fakeStream);
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          Bucket: "test-bucket",
          Key: "media/acc-1/device/file",
        }),
      );
    });

    it("throws InternalError when the body is missing", async () => {
      mockSend.mockResolvedValue({ Body: undefined });

      await expect(sut.getDownloadStream("k")).rejects.toThrow(InternalError);
    });

    it("throws InternalError on R2 failure", async () => {
      mockSend.mockRejectedValue(new Error("R2 error"));

      await expect(sut.getDownloadStream("k")).rejects.toThrow(InternalError);
    });
  });
});
