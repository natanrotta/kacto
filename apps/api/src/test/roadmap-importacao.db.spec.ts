import "reflect-metadata";
import { container } from "@core/container";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase, seedDevice } from "@test/database";
import { PrismaContactImportsRepository } from "@modules/contacts/infrastructure/repository/prisma-contact-imports.repository";
import { ImportContactsUseCase } from "@modules/contacts/application/use-case/contacts/import-contacts.use-case";
import { RunContactImportUseCase } from "@modules/contacts/application/use-case/imports/run-contact-import.use-case";

it.skipIf(noTestDatabase)(
  "simula interrupção depois de efetivar o contato e antes de contabilizar a linha",
  async () => {
    const dev = await seedDevice();
    const { accountId } = dev;
    try {
      const repo = new PrismaContactImportsRepository();
      const run = new RunContactImportUseCase(
        repo,
        container.resolve(ImportContactsUseCase),
      );
      const { id } = await repo.create({
        accountId,
        fileName: "lab.csv",
        file: Buffer.from("Nome,Email\nAna,ana-audit@example.invalid\n"),
        totalRows: 1,
      });
      await repo.start(accountId, id, { Nome: "name", Email: "email" });
      vi.spyOn(repo, "recordBatch").mockRejectedValueOnce(
        new Error("interrupção simulada"),
      );
      const count = () =>
        prisma.contact.count({ where: { account_id: accountId } });
      await expect(run.execute({ accountId, id })).rejects.toThrow(
        "interrupção simulada",
      );
      expect(await count()).toBe(1);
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
