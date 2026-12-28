import { format } from "node:util";
import { mockHistorySyncsRepository } from "@modules/devices/test/history-syncs.mock";
import { mockLoggerProvider } from "@test/mocks";
import { HistorySyncTracker } from "@modules/devices/application/service/history-sync-tracker.service";
it("compara duas instâncias do rastreador que usam um único repositório", async () => {
  const repo = mockHistorySyncsRepository();
  const tracker = () => new HistorySyncTracker(repo, mockLoggerProvider());
  const a = tracker(),
    b = tracker();
  const input = {
    accountId: "conta",
    deviceId: "celular",
    deviceName: "Exemplo",
  };
  const first = await a.start(input, new Date());
  const second = await b.start(input, new Date());
  expect(first.isNew).toBe(true);
  expect((await a.start(input, new Date())).isNew).toBe(false);
  expect(second.isNew).toBe(false);
  expect(first.sync.id).toBe(second.sync.id);
  report(
    "audit second tracker accepted",
    second.isNew,
    "distinct",
    second.sync.id !== first.sync.id,
  );
});

function report(...values: unknown[]) {
  process.stdout.write(format(...values) + "\n");
}
