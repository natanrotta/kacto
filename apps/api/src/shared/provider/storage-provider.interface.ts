import type { Readable } from "node:stream";
import type { ExternalDependencyHealth } from "./health.interface";

/** How the browser treats the file of a signed URL. */
export interface SignedUrlOptions {
  /** `attachment` makes it a download, so an untrusted type never renders. */
  disposition?: "inline" | "attachment";
  /** The name it is saved with. */
  fileName?: string;
  /** The type it is served as, whatever the stored one says. */
  contentType?: string;
  /** Browser-only reuse of a versioned image. */
  privateMaxAgeSeconds?: number;
}

/** What the storage knows about a file. */
export interface StoredFileInfo {
  /** As it was uploaded with. */
  mimeType: string;
  sizeBytes: number;
  modifiedAt: Date;
}

export interface IStorageProvider {
  /** Whether a bucket and credentials are set. Without them nothing is kept. */
  isConfigured(): boolean;
  /**
   * Best-effort liveness probe for the admin status panel. Never throws and is
   * time-bounded: returns `{ configured: false }` when no bucket/credentials
   * are set, else performs a cheap `HeadBucket` and reports `reachable`.
   */
  checkHealth(): Promise<ExternalDependencyHealth>;
  upload(file: Buffer, key: string, mimeType: string): Promise<void>;
  /** Without holding the file in memory. The body must have exactly
   *  `sizeBytes`, or the upload fails. */
  uploadStream(
    body: Readable,
    key: string,
    mimeType: string,
    sizeBytes: number,
  ): Promise<void>;
  /** Inside the storage, without the bytes passing through here. */
  copy(fromKey: string, toKey: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Null when there is no file with this key. */
  stat(key: string): Promise<StoredFileInfo | null>;
  /** Every file under a folder (`prefix` ends with `/`): the files of a
   *  device, or of an account. Returns how many went. */
  deletePrefix(prefix: string): Promise<number>;
  getSignedUrl(
    key: string,
    expiresInSeconds?: number,
    options?: SignedUrlOptions,
  ): Promise<string>;
  /** Streams a private file through the authenticated API. */
  getDownloadStream(key: string): Promise<Readable>;
}
