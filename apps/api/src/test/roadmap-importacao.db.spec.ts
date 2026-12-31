import { indexImport, openImport } from "@modules/contacts/util/import-batches";
import "reflect-metadata";
import { container } from "@core/container";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase, seedDevice } from "@test/database";
import { PrismaContactImportsRepository } from "@modules/contacts/infrastructure/repository/prisma-contact-imports.repository";
import { ImportContactsUseCase } from "@modules/contacts/application/use-case/contacts/import-contacts.use-case";
import { RunContactImportUseCase } from "@modules/contacts/application/use-case/imports/run-contact-import.use-case";

it.skipIf(noTestDatabase)(
  "retoma o preparo interrompido antes de gravar qualquer contato",
  async () => {
    const dev = await seedDevice();
    const { accountId } = dev;
    try {
      const repo = new PrismaContactImportsRepository();
      const run = new RunContactImportUseCase(
        repo,
        container.resolve(ImportContactsUseCase),
      );
      const user = await prisma.user.create({
        data: {
          account_id: accountId,
          name: "Importer",
          email: accountId + "@example.org",
          memberships: { create: { account_id: accountId, role: "ADMIN" } },
        },
      });
      const { id } = await repo.create({
        userId: user.id,
        accountId,
        fileName: "lab.csv",
        file: Buffer.from("Nome,Email\nAna,ana-audit@example.invalid\n"),
        totalRows: 1,
      });
      await repo.start(
        accountId,
        id,
        { Nome: "name", Email: "email" },
        user.id,
      );
      expect(await repo.findProcessing(accountId, "another")).toBeNull();
      expect(
        await repo.finish(accountId, id, { status: "CANCELED" }, "another"),
      ).toBeNull();
      vi.spyOn(repo, "recordBatch").mockRejectedValueOnce(
        new Error("interrupção simulada"),
      );
      const count = () =>
        prisma.contact.count({ where: { account_id: accountId } });
      await expect(run.execute({ accountId, id })).rejects.toThrow(
        "interrupção simulada",
      );
      expect(await count()).toBe(0);
      expect((await repo.findById(accountId, id))?.processedRows).toBe(0);
      await run.execute({ accountId, id });
      const row = await prisma.contact_import.findUniqueOrThrow({
        where: { id },
      });
      expect(await count()).toBe(1);
      expect(row).toMatchObject({
        processed_rows: 1,
        created_count: 1,
        updated_count: 0,
        status: "COMPLETED",
      });
    } finally {
      vi.restoreAllMocks();
      await dev.remove();
    }
  },
  30000,
);

it.skipIf(noTestDatabase)(
  "reads only the requested CSV range and clears metadata with the file",
  async () => {
    const dev = await seedDevice();
    try {
      const repo = new PrismaContactImportsRepository();
      const file = Buffer.from(
        "Name,Email" +
          "\n" +
          "Ana,ana@example.org\n".repeat(100) +
          "José,last@example.org",
      );
      const { layout, totalRows } = indexImport(file, 5);
      const { id } = await repo.create({
        userId: "user",
        accountId: dev.accountId,
        fileName: "test.csv",
        file,
        layout,
        totalRows,
      });
      const source = await openImport(repo, dev.accountId, id);
      expect(await source!.read(100)).toEqual([["José", "last@example.org"]]);
      expect(
        await repo.findFile("other", id, { start: 0, end: 10 }),
      ).toBeNull();
      await repo.discardPending(dev.accountId);
      expect(await repo.layout(dev.accountId, id)).toBeNull();
    } finally {
      await prisma.account.delete({ where: { id: dev.accountId } });
    }
  },
);
