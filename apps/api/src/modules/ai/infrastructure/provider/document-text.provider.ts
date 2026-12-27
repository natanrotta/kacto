import { join, extname } from "node:path";
import { fork } from "node:child_process";
import { injectable } from "tsyringe";
import type { Original } from "../../domain/repository/knowledge-repository.interface";
import { formatOf } from "../../util/validate-file";

@injectable()
export class DocumentTextProvider {
  async extract({ name, bytes }: Original): Promise<string | null> {
    const format = formatOf(name);
    if (format === "txt" || format === "md") return bytes.toString("utf8");
    return new Promise((resolve) => {
      const child = fork(
        join(__dirname, "extract-document" + extname(__filename)),
        [],
        {
          execArgv: ["--max-old-space-size=192"],
          env: {},
          silent: true,
          serialization: "advanced",
          timeout: 30000,
          killSignal: "SIGKILL",
        },
      );
      child.stdout?.resume();
      child.stderr?.resume();
      child.once("message", (result) => {
        resolve(typeof result === "string" ? result : null);
        child.kill();
      });
      child.once("error", () => resolve(null));
      child.once("exit", () => resolve(null));
      child.send({ format, bytes });
    });
  }
}
