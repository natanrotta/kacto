import { injectable } from "tsyringe";
import { jobTransaction } from "@core/database/job-transaction";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { IDeviceProfilesRepository } from "@modules/devices/domain/repository/device-profiles-repository.interface";
import type {
  ProfilePhoto,
  SavedDeviceProfile,
} from "@modules/devices/domain/value-object/device-profile";

const run = async <T>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch (error) {
    throw mapPrismaError(error);
  }
};

// The device row is locked by the guarded update before changing its photo.
function storePhoto(
  tx: Pick<typeof prisma, "device_avatar">,
  deviceId: string,
  key: string | null,
  photo?: ProfilePhoto,
) {
  if (!key || !photo)
    return tx.device_avatar.deleteMany({ where: { device_id: deviceId } });
  const values = {
    key,
    data: new Uint8Array(photo.data),
    mime_type: photo.mimeType,
  };
  return tx.device_avatar.upsert({
    where: { device_id: deviceId },
    create: { device_id: deviceId, ...values },
    update: values,
    select: { device_id: true },
  });
}

@injectable()
export class PrismaDeviceProfilesRepository implements IDeviceProfilesRepository {
  request(
    accountId: string,
    deviceId: string,
    now: Date,
    enqueue: (revision: Date) => Promise<void>,
  ): Promise<Date | null> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        // The row lock serializes concurrent clicks, including equal milliseconds.
        // Use the actual click time separately when protecting uploaded avatars.
        const [row] = await tx.$queryRaw<{ revision: Date }[]>`
        UPDATE device SET profile_requested_at = greatest(
          ${now}::timestamp,
          profile_requested_at + interval '1 millisecond',
          profile_checked_at + interval '1 millisecond'
        ), updated_at = now()
        WHERE id=${deviceId} AND account_id=${accountId} AND deleted_at IS NULL AND NOT is_notifier
        RETURNING profile_requested_at AS revision`;
        if (!row) return null;
        await jobTransaction.run(tx, () => enqueue(row.revision));
        return row.revision;
      }),
    );
  }

  findAvatarKey(accountId: string, deviceId: string): Promise<string | null> {
    return run(async () => {
      const row = await prisma.device.findFirst({
        where: {
          id: deviceId,
          account_id: accountId,
          is_notifier: false,
          deleted_at: null,
        },
        select: { avatar_key: true },
      });
      return row?.avatar_key ?? null;
    });
  }

  readLocalAvatar(accountId: string, deviceId: string, key: string) {
    return run(async () => {
      const row = await prisma.device_avatar.findFirst({
        where: {
          device_id: deviceId,
          key,
          device: {
            account_id: accountId,
            is_notifier: false,
            deleted_at: null,
            avatar_key: key,
          },
        },
        select: { data: true, mime_type: true },
      });
      return row && { data: Buffer.from(row.data), mimeType: row.mime_type };
    });
  }

  saveUploadedAvatar(
    accountId: string,
    deviceId: string,
    avatarKey: string,
    now: Date,
    localPhoto?: ProfilePhoto,
  ): Promise<boolean> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const { count } = await tx.device.updateMany({
          where: {
            id: deviceId,
            account_id: accountId,
            is_notifier: false,
            deleted_at: null,
          },
          data: { avatar_key: avatarKey, avatar_uploaded_at: now },
        });
        if (count) await storePhoto(tx, deviceId, avatarKey, localPhoto);
        return count > 0;
      }),
    );
  }

  saveInternal(
    deviceId: string,
    profile: SavedDeviceProfile | null,
    now: Date,
    expected: Date | null = null,
  ): Promise<boolean> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const [device] = await tx.device.updateManyAndReturn({
          select: { type: true },
          where: { id: deviceId, profile_requested_at: expected },
          data: {
            profile_requested_at: null,
            profile_checked_at: expected && expected > now ? expected : now,
            ...(profile && {
              profile_name: profile.name,
              profile_about: profile.about,
            }),
          },
        });
        if (!device) return false;
        // A newer upload wins even if it landed during the provider request.
        let photoKept = true;
        if (profile && profile.avatarKey !== undefined) {
          const { count } = await tx.device.updateMany({
            where: {
              id: deviceId,
              avatar_uploaded_at: profile.replaceUploadedAt ?? null,
            },
            data: { avatar_key: profile.avatarKey, avatar_uploaded_at: null },
          });
          if (count)
            await storePhoto(
              tx,
              deviceId,
              profile.avatarKey,
              profile.localPhoto,
            );
          photoKept = count > 0 || profile.avatarKey === null;
        }
        const handle = profile?.handle;
        if (!handle) return photoKept;
        switch (device.type) {
          case "WHATSAPP":
            await tx.device.update({
              where: { id: deviceId },
              data: { identifier: handle },
            });
            break;
          case "WHATSAPP_OFFICIAL":
            await tx.device_whatsapp_official.updateMany({
              where: { device_id: deviceId },
              data: {
                display_phone_number: handle,
                ...(profile.name && { verified_name: profile.name }),
              },
            });
            break;
          case "INSTAGRAM":
            await tx.device_instagram.updateMany({
              where: { device_id: deviceId },
              data: { username: handle },
            });
            break;
        }
        return photoKept;
      }),
    );
  }

  endInternal(
    deviceId: string,
    now: Date,
    expected: Date | null = null,
  ): Promise<void> {
    return run(async () => {
      await prisma.device.updateMany({
        where: { id: deviceId, profile_requested_at: expected },
        data: {
          profile_requested_at: null,
          profile_checked_at: expected && expected > now ? expected : now,
        },
      });
    });
  }
}
