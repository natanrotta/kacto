import { HistorySyncTracker } from "@modules/devices/application/service/history-sync-tracker.service";
import { mockLoggerProvider } from "@test/mocks";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { PrismaHistorySyncsRepository } from "./prisma-history-syncs.repository";

describe.skipIf(noTestDatabase)(
  "PrismaHistorySyncsRepository (Postgres)",
  () => {
    const sut = new PrismaHistorySyncsRepository();
    const now = new Date();
    const idleSince = new Date(now.getTime() - 60_000);
    let device: SeededDevice;
    let other: SeededDevice;

    /** What the connector writes while the phone feeds the pairing import. */
    const pairing = (
      of: SeededDevice,
      data: { open: boolean; percent: number | null; at?: Date },
    ) =>
      prisma.device_whatsapp.update({
        where: { device_id: of.deviceId },
        data: {
          sync_history: data.open,
          history_progress: data.percent,
          history_progress_at: data.percent === null ? null : (data.at ?? now),
        },
      });
    const syncHistoryOf = async (of: SeededDevice) =>
      (
        await prisma.device_whatsapp.findUniqueOrThrow({
          where: { device_id: of.deviceId },
        })
      ).sync_history;

    beforeEach(async () => {
      [device, other] = await Promise.all([seedDevice(), seedDevice()]);
    });
    afterEach(async () => {
      await Promise.all([device.remove(), other.remove()]);
    });

    it("admits one owner across replicas and honors remote cancellation and expiry", async () => {
      const a = new HistorySyncTracker(sut, mockLoggerProvider());
      const b = new HistorySyncTracker(
        new PrismaHistorySyncsRepository(),
        mockLoggerProvider(),
      );
      const { deviceId, accountId } = device;
      const input = { accountId, deviceId, deviceName: "Lab" };
      const starts = await Promise.all([
        a.start(input, now),
        b.start(input, now),
      ]);
      expect(starts.filter((s) => s.isNew)).toHaveLength(1);
      const [owner, peer] = starts[0]!.isNew
        ? ([a, b] as const)
        : ([b, a] as const);
      const id = starts[0]!.sync.id;
      expect(starts[1]!.sync.id).toBe(id);
      expect(await owner.begin(id, now)).toBe(true);
      expect(await peer.cancel(other.accountId, id, now)).toBeNull();
      expect((await peer.cancel(accountId, id, now))?.status).toBe("CANCELED");
      expect(await owner.progress(id, { done: 1, total: 2 })).toBe(false);
      const next = await peer.start(input, now);
      await prisma.$executeRaw`UPDATE manual_history_sync SET expires_at=now() WHERE id=${next.sync.id}`;
      expect((await owner.list(accountId, { active: false }))[0]?.status).toBe(
        "FAILED",
      );
      expect((await owner.start(input, now)).isNew).toBe(true);
      expect(await peer.begin(next.sync.id, now)).toBe(false);
    });

    it("tells where the pairing import is, by the device's id", async () => {
      expect(
        await sut.listPairing(device.accountId, idleSince, { active: false }),
      ).toEqual([]);
      await pairing(device, { open: true, percent: 40 });
      const [sync] = await sut.listPairing(device.accountId, idleSince, {
        active: true,
      });
      expect(sync!.toJSON()).toMatchObject({
        id: device.deviceId,
        deviceId: device.deviceId,
        trigger: "PAIRING",
        status: "RUNNING",
        done: 40,
        total: 100,
        finishedAt: null,
      });
    });

    it("is over at 100, or when the phone went quiet", async () => {
      await pairing(device, { open: false, percent: 100 });
      await pairing(other, {
        open: true,
        percent: 70,
        at: new Date(idleSince.getTime() - 1),
      });
      for (const of of [device, other]) {
        expect(
          await sut.listPairing(of.accountId, idleSince, { active: true }),
        ).toEqual([]);
        const [ended] = await sut.listPairing(of.accountId, idleSince, {
          active: false,
        });
        expect(ended!.status).toBe("DONE");
      }
    });

    it("stops the pairing import of a device of the account only (R1)", async () => {
      await pairing(device, { open: true, percent: 40 });
      expect(
        await sut.stopPairing(other.accountId, device.deviceId, idleSince),
      ).toBeNull();
      expect(await syncHistoryOf(device)).toBe(true);

      const stopped = await sut.stopPairing(
        device.accountId,
        device.deviceId,
        idleSince,
      );
      expect(stopped?.toJSON()).toMatchObject({
        status: "CANCELED",
        done: 40,
      });
      expect(await syncHistoryOf(device)).toBe(false);
      expect(
        await sut.listPairing(device.accountId, idleSince, { active: true }),
      ).toEqual([]);
      // Again: as it ended.
      expect(
        (await sut.stopPairing(device.accountId, device.deviceId, idleSince))
          ?.status,
      ).toBe("CANCELED");
    });

    it("turns off one that never reported, and shows nothing of it", async () => {
      await pairing(device, { open: true, percent: null });
      expect(
        await sut.stopPairing(device.accountId, device.deviceId, idleSince),
      ).toBeNull();
      expect(await syncHistoryOf(device)).toBe(false);
      expect(
        await sut.stopPairing(device.accountId, randomUUID(), idleSince),
      ).toBeNull();
    });

    it("lists the chats that have a message to start from, in a stable order", async () => {
      const chat = (jid: string) => addWhatsAppChat(device, jid);
      const [empty, withMessage, second] = await Promise.all([
        chat("1@lid"),
        chat("2@lid"),
        chat("3@lid"),
      ]);
      for (const target of [withMessage, second]) {
        await prisma.message.create({
          data: {
            account_id: device.accountId,
            device_id: device.deviceId,
            chat_id: target.id,
            type: "INBOUND",
            content_type: "text",
            content: JSON.stringify({ text: "oi" }),
            raw: "raw",
            wa_message_id: randomUUID(),
            occurred_at: new Date(),
          },
        });
      }
      const chats = await sut.listChatsInternal(device.deviceId);
      expect(chats.map((c) => c.id)).toEqual(
        [withMessage.id, second.id].sort(),
      );
      expect(chats.map((c) => c.id)).not.toContain(empty.id);
    });
  },
);
