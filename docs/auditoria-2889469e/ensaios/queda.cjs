// Run from the repo root after building @kacto/api, on a fresh audit_roles database.
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.port, "55496");
assert.equal(url.pathname, "/audit_roles");
Object.assign(process.env, {
  NODE_ENV: "local",
  WHATSAPP_ENABLED: "false",
  JEV_API_KEY: "",
  OPENAI_API_KEY: "",
  RESEND_API_KEY: "",
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: "6398",
  REDIS_DB: "7",
});
require("reflect-metadata");
const root = path.resolve("apps/api/dist");
const load = (name) => require(path.join(root, name));
const { container } = load("core/container");
const { prisma } = load("core/database/prisma/prisma-client");
const { PrismaContactImportsRepository } = load(
  "modules/contacts/infrastructure/repository/prisma-contact-imports.repository",
);
const { RunContactImportUseCase } = load(
  "modules/contacts/application/use-case/imports/run-contact-import.use-case",
);
const { ImportContactsUseCase } = load(
  "modules/contacts/application/use-case/contacts/import-contacts.use-case",
);
const { PrismaAiActionsRepository } = load(
  "modules/ai-actions/infrastructure/repository/prisma-ai-actions.repository",
);
const { RunAgentActionUseCase, SweepAiActionsUseCase } = load(
  "modules/ai-actions/application/use-case/actions",
);
const repo = new PrismaContactImportsRepository();
const actions = new PrismaAiActionsRepository();
const silent = { warn: () => {}, error: () => {}, notify: async () => {} };
async function trial(phase, accountId, agentId, id, file) {
  const drop = () => {
    assert.equal(process.env.KACTO_FAULT_CHILD, "yes");
    process.kill(process.pid, "SIGKILL");
  };
  if (phase === "import") repo.recordBatch = drop;
  const run = new RunContactImportUseCase(
    repo,
    container.resolve(ImportContactsUseCase),
  );
  const resume = () => run.execute({ accountId, id });
  if (phase === "import") return resume();
  const send = () =>
    new RunAgentActionUseCase(actions, {}, silent, silent).execute({
      accountId,
      agent: { id: agentId, modeOf: () => "direct" },
      kind: "send_message",
      tokenId: null,
      intentId: "test-send",
      args: { text: "LAB" },
      describe: async () => ({ title: "Lab only" }),
      execute: async () => {
        fs.appendFileSync(file, "receipt\n");
        if (phase === "send") drop();
      },
    });
  if (phase === "send") return send();
  const killAt = (where) => {
    const child = spawnSync(
      process.execPath,
      [__filename, where, accountId, agentId, id, file],
      {
        env: { ...process.env, KACTO_FAULT_CHILD: "yes" },
        timeout: 30000,
        stdio: "inherit",
      },
    );
    assert.equal(child.signal, "SIGKILL");
  };
  killAt("import");
  assert.equal(
    await prisma.contact_import_receipt.count({ where: { import_id: id } }),
    2,
  );
  assert.equal((await repo.findById(accountId, id)).processedRows, 0);
  await resume();
  const final = await prisma.contact_import.findUniqueOrThrow({
    where: { id },
  });
  assert.equal(final.created_count, 2);
  assert.equal(final.updated_count, 0);
  assert.equal(final.processed_rows, 2);
  assert.equal(
    await prisma.contact.count({ where: { account_id: accountId } }),
    2,
  );
  killAt("send");
  const replay = await send();
  assert.equal(replay.status, "repeated");
  assert.equal(replay.action.status, "executing");
  assert.equal(await prisma.ai_action.count(), 1);
  await new SweepAiActionsUseCase(actions, {}, silent, silent, silent).execute(
    new Date(Date.now() + 86400000),
  );
  const again = await send();
  assert.equal(again.actionId, replay.actionId);
  assert.equal(again.action.status, "unconfirmed");
  assert.equal(fs.readFileSync(file, "utf8"), "receipt\n");
  console.log(
    "SIGKILL x2: two imports counted once, one external receipt, same intent unconfirmed",
  );
}
async function main() {
  if (process.argv[2]) return trial(...process.argv.slice(2));
  assert.equal(await prisma.account.count(), 0);
  const account = await prisma.account.create({ data: { name: "Crash lab" } });
  const accountId = account.id;
  const file = path.join(
    require("node:os").tmpdir(),
    "kacto-probe-" + randomUUID(),
  );
  try {
    const agent = await prisma.agent.create({
      data: {
        account_id: accountId,
        key: randomUUID(),
        source: "MCP",
        name: "Lab",
      },
    });
    const { id } = await repo.create({
      accountId,
      fileName: "lab.csv",
      totalRows: 2,
      file: Buffer.from("Nome,Email\nA,a@lab.invalid\nB,b@lab.invalid\n"),
    });
    await repo.start(accountId, id, { Nome: "name", Email: "email" });
    await trial("parent", accountId, agent.id, id, file);
  } finally {
    await prisma.account.delete({ where: { id: accountId } });
    fs.rmSync(file, { force: true });
  }
}
main().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
