import {
  DeleteEventSchema,
  EventSchema,
  CheckSchema,
  SettingsSchema,
  ListSchema,
  PanelListSchema,
  ConfirmationSchema,
} from "./calendar.dto";
describe("calendar inputs", () => {
  const base = {
    day: "2028-02-29",
    start: "23:30",
    duration: 30,
    userId: null,
  };
  const event = { ...base, status: "scheduled", title: "  Sales  " };
  it("only accepts an undated list for a single contact in the panel", () => {
    const contactId = "bfeda2dc-40d4-4ac8-9688-de1709749202";
    expect(PanelListSchema.parse({ contactId })).toEqual({ contactId });
    expect(ListSchema.safeParse({ contactId }).success).toBe(false);
    for (const invalid of [
      {},
      { contactId: "bad" },
      { contactId, from: base.day },
      { contactId, team: true },
      { contactId, accountId: contactId },
      { contactId, from: "2030-01-01", to: "2030-02-13" },
    ])
      expect(PanelListSchema.safeParse(invalid).success).toBe(false);
  });
  it("requires a version and rejects a client-supplied account or creator on deletion", () => {
    expect(DeleteEventSchema.safeParse({ version: 1 }).success).toBe(true);
    expect(DeleteEventSchema.safeParse({ version: 0 }).success).toBe(false);
    expect(
      DeleteEventSchema.safeParse({ version: 1, accountId: "other" }).success,
    ).toBe(false);
  });
  it("accepts a timed account event ending at midnight", () => {
    expect(EventSchema.parse(event).title).toBe("Sales");
    expect(CheckSchema.safeParse(base).success).toBe(true);
  });
  it.each([
    { day: "2027-02-29" },
    { start: "24:00" },
    { duration: 31 },
    { duration: 0 },
    { duration: 1.1 },
    { allDay: true },
    { accountId: "other" },
    { title: " " },
    { color: "unknown" },
    { status: "unknown" },
    { version: 0 },
  ])("refuses invalid events %o", (input) => {
    expect(EventSchema.safeParse({ ...event, ...input }).success).toBe(false);
  });
  it("limits calendar spans and confirmation tokens", () => {
    expect(
      ListSchema.safeParse({ from: "2030-01-01", to: "2030-02-13" }).success,
    ).toBe(false);
    expect(
      ConfirmationSchema.safeParse({ token: ".".repeat(43) }).success,
    ).toBe(false);
  });
  it("accepts split shifts and rejects overlaps, empty account defaults and reversed shifts", () => {
    const window = { weekday: 2, start: "09:00", end: "12:00" };
    const config = (start: string) =>
      SettingsSchema.safeParse({
        scope: "personal",
        hours: {
          duration: 45,
          windows: [window, { ...window, start, end: "15:00" }],
        },
      }).success;
    expect(config("12:00")).toBe(true);
    expect(config("11:59")).toBe(false);
    expect(config("15:00")).toBe(false);
    expect(
      SettingsSchema.safeParse({ scope: "account", hours: null }).success,
    ).toBe(false);
  });
});
