import { freeSlots, interval, local, nextDay } from "./calendar";

describe("calendar availability", () => {
  const day = "2030-01-07";
  const hours = {
    duration: 30,
    windows: [
      { weekday: 1, start: "09:00", end: "10:30" },
      { weekday: 1, start: "13:00", end: "14:00" },
    ],
  };
  const now = new Date("2030-01-07T12:00:00Z");
  it("uses the entire duration, keeps adjacent boundaries and excludes lunch and past starts", () => {
    const booked = [interval({ day, start: "09:50", duration: 20 })];
    expect(freeSlots(day, 30, hours, booked, now)).toEqual({
      duration: 30,
      slots: ["13:00", "13:30"],
      nextDay: null,
      nextSlots: [],
    });
    expect(freeSlots(day, 45, hours, [], now).slots).toEqual([
      "09:45",
      "13:00",
    ]);
  });
  it("finds an exact gap between two off-grid commitments", () => {
    const booked = ["09:45", "09:00"].map((start) =>
      interval({ day, start, duration: 15 }),
    );
    const shift = {
      duration: 30,
      windows: [{ weekday: 1, start: "09:00", end: "10:00" }],
    };
    expect(freeSlots(day, 30, shift, booked, now)).toMatchObject({
      slots: ["09:15"],
      nextDay: null,
    });
  });
  it("suggests the next working day with room, bounded by 31 days", () => {
    expect(freeSlots(day, 90, hours, [], now)).toEqual({
      slots: [],
      duration: 90,
      nextDay: "2030-01-14",
      nextSlots: ["09:00"],
    });
    expect(freeSlots("2030-01-13", 30, hours, [], now).nextSlots).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "13:00",
      "13:30",
    ]);
    expect(freeSlots("2099-12-31", 30, hours, [], now).nextDay).toBeNull();
    expect(freeSlots(day, 91, hours, [], now).nextDay).toBeNull();
  });
  it("preserves local dates across midnight and leap days", () => {
    expect(
      local(
        interval({ day: "2028-02-29", start: "23:00", duration: 60 }).ends_at,
      ),
    ).toBe("2028-03-01T00:00");
    expect(nextDay("2028-02-28")).toBe("2028-02-29");
  });
});
