// Started via IPC only in the throwaway checkout made by test-event-load.sh.
const assert = require("node:assert/strict");
assert(process.send && process.env.PREVIOUS_API_DIR === process.cwd());
assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
require("reflect-metadata");
const { app } = require("./src/core/http/index.ts");
const server = app.listen(0, "127.0.0.1", () => process.send(server.address().port));
process.on("disconnect", () => process.exit(0));
