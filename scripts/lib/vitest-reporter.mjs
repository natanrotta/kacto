// Vitest 1 (Web) and 3 (API) both implement the task reporter interface.
import { writeFileSync } from "node:fs";
import { relative } from "node:path";
export default class Inventory {
  tests = new Map();
  lastUpdate = 0;
  onCollected(files) {
    const visit = (task) => {
      if (task.type === "suite") task.tasks.forEach(visit);
      else this.tests.set(task.id, task.result);
    };
    files.forEach(visit);
  }
  onTaskUpdate(packs) {
    for (const [id, state] of packs) if (this.tests.has(id)) this.tests.set(id, state);
    if (Date.now() - this.lastUpdate < 5000) return;
    this.lastUpdate = Date.now();
    let passed = 0,
      failed = 0,
      retries = 0;
    for (const state of this.tests.values()) {
      if (state?.state === "pass") passed++;
      if (state?.state === "fail") failed++;
      retries += state?.retryCount ?? 0;
    }
    process.stdout.write(
      "[progress] Vitest passed=" +
        passed +
        " failed=" +
        failed +
        " retries=" +
        retries +
        " collected=" +
        this.tests.size +
        "\n"
    );
  }
  onFinished(files, errors) {
    const suites = files.map((file) => {
      const cases = [];
      function visit(task) {
        if (task.type === "suite") return task.tasks.forEach(visit);
        cases.push({
          id: task.id,
          state: task.result?.state ?? task.mode,
          retries: task.result?.retryCount ?? 0,
        });
      }
      visit(file);
      return { file: relative(process.cwd(), file.filepath), cases };
    });
    writeFileSync(
      process.env.KACTO_VITEST_REPORT,
      JSON.stringify({ suites, errors: errors?.length ?? 0 }),
      { flag: "wx", mode: 0o600 }
    );
  }
}
