import type {
  FullConfig,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";

export default class Progress implements Reporter {
  total = 0;
  done = 0;
  retries = 0;
  failures = 0;
  onBegin(_: FullConfig, suite: Suite) {
    this.total = suite.allTests().length;
  }
  onTestEnd(test: TestCase, result: TestResult) {
    if (result.retry) this.retries++;
    if (result.status !== test.expectedStatus) this.failures++;
    if (result.status === test.expectedStatus || result.retry >= test.retries)
      this.done++;
    process.stdout.write(
      "[progress] " +
        this.done +
        "/" +
        this.total +
        " failed attempts=" +
        this.failures +
        " retries=" +
        this.retries +
        " " +
        result.status +
        " " +
        result.duration +
        "ms " +
        test.title +
        "\n",
    );
    if (result.error)
      process.stderr.write(
        (result.error.message ?? "Playwright failure") + "\n",
      );
  }
}
