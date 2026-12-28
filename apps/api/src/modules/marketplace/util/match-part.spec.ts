import { matchPart } from "./match-part";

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
