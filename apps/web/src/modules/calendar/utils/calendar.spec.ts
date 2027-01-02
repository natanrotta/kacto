import { eventColor } from "@/shared/utils/date/calendar";
import { describe, it, expect } from "vitest";
import type { CalendarEventDTO } from "@kacto/shared-types";
import {
  period,
  shift,
  validTime,
  validWindows,
  positionEvents,
  eventInput,
} from "./calendar";
const event: CalendarEventDTO = {
  id: "id",
  userId: "u",
  userName: "Demo",
  contactId: "c",
  contactName: "Joe",
  dealId: "d",
  title: "Sales",
  status: "confirmed",
  day: "2028-02-29",
  start: "09:00",
  duration: 30,
  hasEmail: true,
  invited: true,
  editable: true,
  version: 3,
};
describe("calendar layout", () => {
  it("keeps automatic colors stable and honors an explicit color", () => {
    expect(eventColor(event)).toBe(eventColor({ ...event }));
    expect(eventColor({ id: "00000001" })).not.toBe(
      eventColor({ id: "00000002" }),
    );
    expect(eventColor({ ...event, color: "mint" })).toBe("mint");
  });
  it("includes full weeks, including the six rows of January 2027", () => {
    const month = period("2027-01-31", "month");
    expect(month.days).toHaveLength(42);
    expect(month.from).toBe("2026-12-27");
    expect(month.to).toBe("2027-02-06");
    expect(period("2027-01-01", "week").days).toEqual(month.days.slice(0, 7));
    expect(period("2027-01-02", "day").days).toEqual(["2027-01-02"]);
    expect(shift("2028-01-31", "month", 1)).toBe("2028-02-29");
  });
  it("shares the available width among overlapping events only", () => {
    const placements = positionEvents([
      event,
      { ...event, start: "09:15" },
      { ...event, start: "09:30" },
      { ...event, start: "10:00" },
    ]);
    expect(placements.map((p) => [p.column, p.group.width])).toEqual([
      [0, 2],
      [1, 2],
      [0, 2],
      [0, 1],
    ]);
  });
  it("moves an event without resending its invitation or losing the deal", () => {
    expect(eventInput(event)).toEqual({
      userId: "u",
      contactId: "c",
      dealId: "d",
      title: "Sales",
      status: "confirmed",
      day: event.day,
      start: "09:00",
      duration: 30,
      version: 3,
    });
    expect(validTime({ ...event, start: "23:30" })).toBe(true);
    expect(validTime({ ...event, start: "23:31" })).toBe(false);
    expect(validTime({ ...event, day: "2027-02-29" })).toBe(false);
  });
  it("checks incomplete, adjacent and conflicting shifts", () => {
    const first = { weekday: 1, start: "09:00", end: "12:00" };
    expect(
      validWindows([first, { ...first, start: "12:00", end: "16:00" }]),
    ).toBe(true);
    expect(validWindows([first, { ...first, weekday: 2 }])).toBe(true);
    expect(
      validWindows([first, { ...first, start: "11:45", end: "13:00" }]),
    ).toBe(false);
    expect(validWindows([{ ...first, start: "" }])).toBe(false);
  });
});
