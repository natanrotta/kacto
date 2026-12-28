import "reflect-metadata";
import { container } from "@core/container";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase, seedDevice } from "@test/database";
import { PrismaContactImportsRepository } from "@modules/contacts/infrastructure/repository/prisma-contact-imports.repository";
import { ImportContactsUseCase } from "@modules/contacts/application/use-case/contacts/import-contacts.use-case";
import { RunContactImportUseCase } from "@modules/contacts/application/use-case/imports/run-contact-import.use-case";

import { addWhatsAppChat } from "@test/chats";
import { setTimeout as delay } from "node:timers/promises";
it.skipIf(noTestDatabase)(
  "measures chat reads in another account during a 10k import",
  async () => {
    expect(new URL(process.env["API_TEST_DATABASE_URL"]!).pathname).toBe(
      "/audit_2889",
    );
    const bulk = await seedDevice(),
      small = await seedDevice();
    try {
      const chat = await addWhatsAppChat(small, "90001111@lid", {
        name: "Example",
      });
      const sample = async () => {
        const start = performance.now();
        const row = await prisma.chat.findFirstOrThrow({
          where: { account_id: small.accountId, id: chat.id },
          select: { id: true, contact_id: true },
        });
        expect(row.contact_id).toBe(chat.contact_id);
        return performance.now() - start;
      };
      const p95 = (xs: number[]) =>
        Number(
          xs.sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1]!.toFixed(2),
        );
      const baseline = [],
        mixed: number[] = [];
      for (let i = 0; i < 100; i++) {
        baseline.push(await sample());
        await delay(15);
      }
      const accountId = bulk.accountId;
      const repo = new PrismaContactImportsRepository();
      const run = new RunContactImportUseCase(
        repo,
        container.resolve(ImportContactsUseCase),
      );
      const n = 10000;
      const file = Buffer.from(
        "Nome,Email\n" +
          Array.from(
            { length: n },
            (_, i) => "LAB " + i + ",pingo" + i + "@example.invalid",
          ).join("\n"),
      );
      const { id } = await repo.create({
        accountId,
        fileName: "volume.csv",
        file,
        totalRows: n,
      });
      await repo.start(accountId, id, { Nome: "name", Email: "email" });
      const start = performance.now();
      let finished = false,
        turns = 0;
      const monitor = (async () => {
        while (!finished) {
          mixed.push(await sample());
          await delay(15);
        }
      })();
      try {
        do {
          turns++;
        } while (await run.execute({ accountId, id }));
      } finally {
        finished = true;
        await monitor;
      }
      const row = await prisma.contact_import.findUniqueOrThrow({
        where: { id },
      });
      expect(row).toMatchObject({
        created_count: n,
        processed_rows: n,
        status: "COMPLETED",
        updated_count: 0,
      });
      expect(
        await prisma.contact.count({ where: { account_id: accountId } }),
      ).toBe(n);
      process.stdout.write(
        "audit volume " +
          JSON.stringify({
            n,
            turns,
            seconds: (performance.now() - start) / 1000,
            baselineMs: p95(baseline),
            mixedMs: p95(mixed),
            samples: mixed.length,
          }) +
          "\n",
      );
    } finally {
      await bulk.remove();
      await small.remove();
    }
  },
  600000,
);
