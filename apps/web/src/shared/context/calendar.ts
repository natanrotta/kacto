import { createContext, useContext } from "react";
import type { CalendarEventDTO } from "@kacto/shared-types";
export interface CalendarSeed {
  event?: CalendarEventDTO;
  contactId?: string;
  dealId?: string;
  userId?: string | null;
  day?: string;
  start?: string;
  slots?: boolean;
}
export const CalendarContext = createContext<
  ((seed: CalendarSeed) => void) | null
>(null);
export function useOpenCalendar() {
  return useContext(CalendarContext);
}
