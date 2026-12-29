import { InMemoryContactImportsRepository } from "../test/in-memory-contact-imports.repository";
import { indexImport, openImport } from "./import-batches";
import { readContactImportFile } from "./contact-import-file";
it.each(["utf8", "latin1"] as const)(
  "resumes by byte offset in %s with quoted line breaks",
  async (encoding) => {
    const lines = Array.from(
      { length: 201 },
      (_, index) => `"João ""${index}""
Silva";${index}@example.org`,
    );
    const file = Buffer.from(
      ["Nome;Email", ...lines].join("\r\n\r\n"),
      encoding,
    );
    const { layout, previewRows, totalRows } = indexImport(file, 5);
    expect(totalRows).toBe(201);
    expect(layout.offsets).toHaveLength(4);
    const all = readContactImportFile(file).rows;
    expect(previewRows).toEqual(all.slice(0, 5));
    const repo = new InMemoryContactImportsRepository();
    const { id } = await repo.create({
      file,
      layout,
      totalRows,
      fileName: "test.csv",
      accountId: "a",
    });
    const read = vi.spyOn(repo, "findFile");
    const source = await openImport(repo, "a", id);
    expect(await source!.read(100)).toEqual(all.slice(100, 200));
    expect(read).toHaveBeenCalledExactlyOnceWith("a", id, {
      start: layout.offsets[1],
      end: layout.offsets[2],
    });
    expect(await source!.read(200)).toEqual(all.slice(200));
    expect(await openImport(repo, "b", id)).toBeNull();
  },
);

it("rejects oversized headers and records before deduplication", () => {
  const wide = Array(201).fill("same").join(",");
  for (const csv of [wide, "a,b\n" + wide])
    expect(() => indexImport(Buffer.from(csv), 5)).toThrow(
      "Too many CSV columns",
    );
  expect(
    indexImport(Buffer.from(Array(200).fill("same").join(",")), 5).layout
      .headers,
  ).toHaveLength(200);
});
