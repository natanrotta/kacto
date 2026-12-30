import { SectorSchema, SetChatSectorSchema } from "./sector.dto";
import { DashboardInboxPageSchema } from "./conversation.dto";
const input = {
  name: " Comercial ",
  emoji: "👩🏽‍💻",
  color: "blue",
  membershipIds: [],
};
const id = "d3b28f34-b6b3-48ce-b401-c48b95a13f56";
describe("Sectors", () => {
  it("accepts a name without outer spaces, only supported visuals and distinct seats", () => {
    expect(SectorSchema.parse(input).name).toBe("Comercial");
    for (const extra of [
      { name: " " },
      { name: "a".repeat(81) },
      { accountId: id },
      { emoji: "🚀🚀" },
      { emoji: "bad" },
      { color: "invalid" },
      { membershipIds: [id, id] },
    ])
      expect(SectorSchema.safeParse({ ...input, ...extra }).success).toBe(
        false,
      );
  });
  it("distinguishes clearing a chat from filtering unassigned chats", () => {
    expect(SetChatSectorSchema.parse({ sectorId: null })).toEqual({
      sectorId: null,
    });
    expect(SetChatSectorSchema.safeParse({ sectorId: "none" }).success).toBe(
      false,
    );
    for (const sectorId of ["none", id])
      expect(DashboardInboxPageSchema.parse({ sectorId })).toMatchObject({
        sectorId,
      });
    expect(
      DashboardInboxPageSchema.safeParse({ sectorId: "invalid" }).success,
    ).toBe(false);
  });
});
