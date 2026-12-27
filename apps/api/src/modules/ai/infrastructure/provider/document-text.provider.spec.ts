import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateFile } from "../../util/validate-file";
import { DocumentTextProvider } from "./document-text.provider";

describe("DocumentTextProvider", () => {
  it.each(["doc", "docx", "pdf"])(
    "extracts the body of a real %s document",
    async (format) => {
      const name = "pingo-kb." + format;
      const bytes = readFileSync(join(__dirname, "../../test", name));
      await validateFile({ name, bytes, mime: "application/octet-stream" });
      expect(
        await new DocumentTextProvider().extract({ name, bytes }),
      ).toContain("Conhecimento de teste");
    },
    15000,
  );
  it("handles an unreadable PDF", async () => {
    expect(
      await new DocumentTextProvider().extract({
        name: "x.pdf",
        bytes: Buffer.from("%PDF-"),
      }),
    ).toBeNull();
  }, 15000);
});
