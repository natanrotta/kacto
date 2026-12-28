import { format } from "node:util";
import "reflect-metadata";
import { container } from "@core/container";
import { prisma } from "@core/database/prisma/prisma-client";
import { seedDevice } from "@test/database";
import { PrismaContactImportsRepository } from "@modules/contacts/infrastructure/repository/prisma-contact-imports.repository";
import { ImportContactsUseCase } from "@modules/contacts/application/use-case/contacts/import-contacts.use-case";
import { RunContactImportUseCase } from "@modules/contacts/application/use-case/imports/run-contact-import.use-case";

it("simula interrupção depois de efetivar o contato e antes de contabilizar a linha", async () => {
  expect(new URL(process.env["API_TEST_DATABASE_URL"]!).port).toBe("55496");
  expect(new URL(process.env["API_TEST_DATABASE_URL"]!).hostname).toBe(
    "127.0.0.1",
  );
  expect(new URL(process.env["API_TEST_DATABASE_URL"]!).pathname).toBe(
    "/audit_2889",
  );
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
    report(
      "audit first",
      await count(),
      (await repo.findById(accountId, id))?.processedRows,
    );
    await run.execute({ accountId, id });
    const row = await prisma.contact_import.findUniqueOrThrow({
      where: { id },
    });
    report(
      "audit after",
      JSON.stringify({
        contacts: await count(),
        processed: row.processed_rows,
        created: row.created_count,
        updated: row.updated_count,
        status: row.status,
      }),
    );
  } finally {
    vi.restoreAllMocks();
    await dev.remove();
  }
}, 30000);

function report(...values: unknown[]) {
  process.stdout.write(format(...values) + "\n");
}
