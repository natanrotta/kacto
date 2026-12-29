import { deviceEventPayload } from "@modules/events/domain/value-object/device-event-contract";
import type { DeviceEventPayloads, DeviceEventType } from "@pingo/shared-types";
import type { Prisma } from "@generated/prisma/client";

/** Postgres tells the jobs here, when the transaction commits. The connector
 *  uses the same channel. */
export const DEVICE_EVENTS_CHANNEL = "device_events";

/**
 * Adds an event to a device's log. It MUST be the last thing in the
 * transaction: the lock it takes on the stream is what makes `seq` follow the
 * commit order. The connector does the same (`appendEvent`, in
 * apps/connector/internal/db/events.go): change both together.
 */
export async function appendDeviceEvent<T extends DeviceEventType>(
  tx: Prisma.TransactionClient,
  deviceId: string,
  type: T,
  payload: DeviceEventPayloads[T],
): Promise<void> {
  return appendDeviceEvents(tx, [deviceId], type, payload);
}

/** Append one identical event to each distinct stream. Acquire the stream
 * locks in device order and notify listeners only for the inserted rows. */
export async function appendDeviceEvents<T extends DeviceEventType>(
  tx: Prisma.TransactionClient,
  deviceIds: string[],
  type: T,
  payload: DeviceEventPayloads[T],
): Promise<void> {
  if (!deviceIds.length) return;
  const disposition = deviceEventPayload(type, payload) ? null : "quarantined";
  await tx.$executeRaw`
    WITH advanced AS (
      INSERT INTO device_event_stream (device_id, last_seq)
      SELECT DISTINCT id, 1 FROM unnest(${deviceIds}::text[]) AS ids(id) ORDER BY id
      ON CONFLICT (device_id) DO UPDATE SET last_seq = device_event_stream.last_seq + 1
      RETURNING device_id, last_seq
    ), saved AS (
      INSERT INTO device_event (device_id, seq, type, disposition, payload)
      SELECT device_id, last_seq, ${type}, ${disposition}, ${JSON.stringify(payload)}::jsonb
      FROM advanced
      RETURNING device_id
    )
    SELECT pg_notify(${DEVICE_EVENTS_CHANNEL}, device_id) FROM saved`;
}
