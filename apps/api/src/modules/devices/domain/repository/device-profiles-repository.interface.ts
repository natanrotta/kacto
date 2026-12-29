import type {
  ProfilePhoto,
  SavedDeviceProfile,
} from "../value-object/device-profile";

/**
 * The device's own profile and the refreshes of it, on connection or by request (the `device-profile` job). A refresh is pending while
 * `profile_requested_at` is set.
 */
export interface IDeviceProfilesRepository {
  // ── Tenant-scoped (request-driven, R1) ──────────────────────────────────
  /** Save a monotonic revision and enqueue it in the same database transaction.
   * The callback must only enqueue work. A foreign device returns null. */
  request(
    accountId: string,
    deviceId: string,
    now: Date,
    enqueue: (revision: Date) => Promise<void>,
  ): Promise<Date | null>;
  /** The storage key of the device's photo; null when it has none, or when the
   *  device is of another account. */
  findAvatarKey(accountId: string, deviceId: string): Promise<string | null>;
  readLocalAvatar(
    accountId: string,
    deviceId: string,
    key: string,
  ): Promise<ProfilePhoto | null>;
  /** Stores the photo the user uploaded, which takes precedence on reconnect;
   *  false for a device of another account, or one that is gone. Local bytes are replaced in the same transaction. */
  saveUploadedAvatar(
    accountId: string,
    deviceId: string,
    avatarKey: string,
    now: Date,
    localPhoto?: ProfilePhoto,
  ): Promise<boolean>;

  // ── System-triggered (no tenant scope; never reachable from a request) ───
  /** Ends the refresh with what the provider told. A `handle` updates the
   *  number or the username of the type. Only a manual refresh may replace an earlier upload. False when the device is gone, or when the `avatarKey` given
   *  was not stored because the user uploaded one: its file is then the
   *  caller's to delete. */
  saveInternal(
    deviceId: string,
    profile: SavedDeviceProfile | null,
    now: Date,
    expected?: Date | null,
  ): Promise<boolean>;
  /** Ends a refresh that failed, keeping the old profile: a person asks
   *  again. */
  endInternal(
    deviceId: string,
    now: Date,
    expected?: Date | null,
  ): Promise<void>;
}
