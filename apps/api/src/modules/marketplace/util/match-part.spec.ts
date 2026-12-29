import { matchPart, matchingParts } from "./match-part";

describe("matchPart", () => {
  it.each(["agent", "pipeline", "email", "fieldTemplate"] as const)(
    "reuses a matching %s without changing its name and rejects custom name collisions",
    (type) => {
      const existing = [{ id: "1", name: "RECEPÇÃO" }];
      expect(
        matchPart(existing, [], type, "key", " Recepção ".normalize("NFD")),
      ).toBe(existing[0]);
      expect(() =>
        matchPart(existing, [], type, "key", "Other", " recepção "),
      ).toThrow("Name already in use");
      expect(
        matchPart(existing, [], type, "key", "Other", "Available"),
      ).toBeUndefined();
    },
  );
  it("prefers the original record after renaming as long as it is still present", () => {
    const previous = [
      {
        key: "key",
        type: "pipeline" as const,
        id: "1",
        label: "Venda",
        stages: [],
        isNew: true,
      },
    ];
    const existing = [
      { id: "2", name: "Venda" },
      { id: "1", name: "Equipe" },
    ];
    expect(matchPart(existing, previous, "pipeline", "key", "Venda")).toBe(
      existing[1],
    );
    expect(
      matchPart(existing.slice(0, 1), previous, "pipeline", "key", "Venda"),
    ).toBe(existing[0]);
  });
});

it("matches a renamed installation on page three without retaining the rest of the catalog", async () => {
  const parts = Array.from({ length: 201 }, (_, i) => ({
    id: String(i + 100),
    name: i === 0 ? "Recepção" : String(i),
  }));
  const previous = [
    {
      type: "pipeline" as const,
      key: "key",
      label: "Recepção",
      stages: [],
      isNew: true,
      id: "300",
    },
  ];
  const read = vi.fn(async (after?: string) =>
    parts.filter((item) => !after || item.id > after).slice(0, 100),
  );
  const selected = await matchingParts(
    read,
    [{ name: " Recepção ".normalize("NFD") }],
    previous,
    "pipeline",
  );
  expect(read.mock.calls).toEqual([[undefined], ["199"], ["299"]]);
  expect(selected).toHaveLength(2);
  expect(matchPart(selected, previous, "pipeline", "key", "Recepção")?.id).toBe(
    "300",
  );
});
