import { Readable } from "node:stream";
import { injectable } from "tsyringe";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  CopyObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  IStorageProvider,
  SignedUrlOptions,
  StoredFileInfo,
  ExternalDependencyHealth,
} from "@shared/provider";
import { AppError, InternalError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { logger } from "@core/http/logger";
import { env } from "../../config";

/** Upper bound on the health probe so a slow/hung R2 never stalls the status
 *  panel. The panel degrades to "inacessível"; it never waits. */
const HEALTH_PROBE_TIMEOUT_MS = 3000;

@injectable()
export class R2StorageProvider implements IStorageProvider {
  private readonly r2?: S3Client;
  private readonly bucket: string;

  constructor() {
    const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } =
      env;
    this.bucket = R2_BUCKET ?? "";
    if (
      !R2_ACCOUNT_ID ||
      !R2_BUCKET ||
      !R2_ACCESS_KEY_ID ||
      !R2_SECRET_ACCESS_KEY
    )
      return;

    // Use only Cloudflare's S3-compatible endpoint and bucket-scoped credentials.
    this.r2 = new S3Client({
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      region: "auto",
      forcePathStyle: true,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
      // Keep Content-Length on streaming uploads instead of aws-chunked trailers.
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }

  private get client(): S3Client {
    if (!this.r2) throw new InternalError("R2 is not configured");
    return this.r2;
  }

  isConfigured(): boolean {
    return Boolean(this.r2);
  }

  async checkHealth(): Promise<ExternalDependencyHealth> {
    if (!this.isConfigured()) {
      return { configured: false, reachable: false };
    }
    try {
      // HeadBucket is the cheapest liveness call — it transfers no object data
      // and confirms both connectivity and that the credentials can see the
      // bucket. Bounded by an AbortSignal so the panel never hangs.
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }), {
        abortSignal: AbortSignal.timeout(HEALTH_PROBE_TIMEOUT_MS),
      });
      return { configured: true, reachable: true };
    } catch (error) {
      logger.warn(
        {
          service: "r2",
          bucket: this.bucket,
          error: error instanceof Error ? error.message : String(error),
        },
        "R2 health probe failed",
      );
      return { configured: true, reachable: false };
    }
  }

  async upload(file: Buffer, key: string, mimeType: string): Promise<void> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file,
          ContentType: mimeType,
        }),
      );
    } catch (error) {
      throw new InternalError(
        "Failed to upload file",
        error,
        ErrorCodes.FILE_UPLOAD_FAILED,
      );
    }
  }

  async uploadStream(
    body: Readable,
    key: string,
    mimeType: string,
    sizeBytes: number,
  ): Promise<void> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: mimeType,
          ContentLength: sizeBytes,
        }),
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new InternalError(
        "Failed to upload file",
        error,
        ErrorCodes.FILE_UPLOAD_FAILED,
      );
    }
  }

  async copy(fromKey: string, toKey: string): Promise<void> {
    try {
      await this.client.send(
        new CopyObjectCommand({
          Bucket: this.bucket,
          // The source is `bucket/key`, each part of the key URL-encoded.
          CopySource: `${this.bucket}/${fromKey.split("/").map(encodeURIComponent).join("/")}`,
          Key: toKey,
        }),
      );
    } catch (error) {
      throw new InternalError(
        "Failed to copy file",
        error,
        ErrorCodes.FILE_UPLOAD_FAILED,
      );
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
    } catch (error) {
      throw new InternalError("Failed to delete file", error);
    }
  }

  async stat(key: string): Promise<StoredFileInfo | null> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return {
        mimeType: head.ContentType ?? "application/octet-stream",
        sizeBytes: head.ContentLength ?? 0,
        modifiedAt: head.LastModified ?? new Date(0),
      };
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } })
        .$metadata?.httpStatusCode;
      if (status === 404) return null;
      throw new InternalError("Failed to read file", error);
    }
  }

  async deletePrefix(prefix: string): Promise<number> {
    // Never the whole bucket, and never half a folder's name.
    if (!prefix.endsWith("/") || prefix.length < 2) {
      throw new InternalError("A prefix to delete must be a folder");
    }
    let deleted = 0;
    try {
      for (;;) {
        // Always the first page: what was listed is gone by the next call.
        const page = await this.client.send(
          new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix }),
        );
        const keys = (page.Contents ?? []).flatMap(({ Key }) =>
          Key ? [{ Key }] : [],
        );
        if (keys.length === 0) return deleted;
        const result = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: { Objects: keys, Quiet: true },
          }),
        );
        const failed = result.Errors?.length ?? 0;
        deleted += keys.length - failed;
        // Something stays: asking again would list it forever.
        if (failed > 0) {
          throw new Error(`${failed} files could not be deleted`);
        }
      }
    } catch (error) {
      throw new InternalError("Failed to delete files", error);
    }
  }

  async getSignedUrl(
    key: string,
    expiresInSeconds = 3600,
    {
      disposition,
      fileName,
      contentType,
      privateMaxAgeSeconds,
    }: SignedUrlOptions = {},
  ): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(disposition && {
        ResponseContentDisposition: fileName
          ? `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`
          : disposition,
      }),
      ...(contentType && { ResponseContentType: contentType }),
      ...(privateMaxAgeSeconds && {
        ResponseCacheControl: `private, max-age=${privateMaxAgeSeconds}`,
      }),
    });

    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  async getDownloadStream(key: string): Promise<Readable> {
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );

      const body = response.Body;
      if (!body) {
        throw new InternalError(
          "Empty response body from R2",
          undefined,
          ErrorCodes.FILE_DOWNLOAD_FAILED,
        );
      }
      return body as Readable;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new InternalError(
        "Failed to open download stream",
        error,
        ErrorCodes.FILE_DOWNLOAD_FAILED,
      );
    }
  }
}
