import { useEffect, useReducer } from "react";
import type { ChatWindowSource } from "@kacto/shared-types";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
/** `human`: the 24 h are over, and only a person may still answer. */
export type WindowKind = ChatWindowSource | "human";
/** How long the window lasts, by what opened it. */
const WINDOW_MS: Record<WindowKind, number> = {
  standard: 24 * HOUR_MS,
  ad: 7 * 24 * HOUR_MS,
  human: 7 * 24 * HOUR_MS,
};
/** Under this, the window is about to close (red). */
const EXPIRING_MS = 2 * HOUR_MS;
/** Under this, the window is running out (violet). */
const ENDING_MS = 8 * HOUR_MS;

/**
 * The four bands of the prototype's window indicator:
 * - `open`: 8 h or more left (green);
 * - `ending`: under 8 h (violet: attention, never yellow);
 * - `expiring`: under 2 h (red);
 * - `closed`: it closed, or the person never wrote (gray).
 */
export type WindowBand = "open" | "ending" | "expiring" | "closed";

export interface MessagingWindow {
  /** `never`: the person never wrote. */
  state: "open" | "closed" | "never";
  band: WindowBand;
  /** Whole minutes left; 0 is less than one. */
  minutesLeft: number;
  /** How much of the whole window is left, from 0 to 1. */
  fraction: number;
  /** `ad`: the 7 days Instagram gives to who came from an ad. */
  source: WindowKind;
  closesAt: string | null;
}

const bandOf = (left: number): WindowBand => {
  if (left <= 0) return "closed";
  if (left < EXPIRING_MS) return "expiring";
  return left < ENDING_MS ? "ending" : "open";
};

/**
 * The reply window of an official WhatsApp or Instagram chat, in which
 * anything can be sent. It has a timer of its own, so it counts down, changes band and closes
 * on time with no request, and it opens again with a later `closesAt`. Every
 * render reads the clock, so a timer that was late (a computer that slept)
 * only delays the next render.
 *
 * @param clockOffset how much the server's clock is ahead of this one
 */
export function useMessagingWindow(
  closesAt: string | null,
  clockOffset: number,
  source: WindowKind | null = null,
): MessagingWindow {
  const opened = source ?? "standard";
  const [tick, renderAgain] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    if (closesAt === null) return;
    const left = Date.parse(closesAt) - (Date.now() + clockOffset);
    if (left <= 0) return;
    // Right after the number of minutes changes. The last one is the closing.
    const timer = setTimeout(renderAgain, (left % MINUTE_MS) + 1);
    return () => clearTimeout(timer);
  }, [closesAt, clockOffset, tick]);

  if (closesAt === null) {
    return {
      state: "never",
      band: "closed",
      minutesLeft: 0,
      fraction: 0,
      source: opened,
      closesAt,
    };
  }
  const left = Date.parse(closesAt) - (Date.now() + clockOffset);
  return {
    state: left > 0 ? "open" : "closed",
    band: bandOf(left),
    minutesLeft: Math.max(0, Math.floor(left / MINUTE_MS)),
    fraction: Math.min(1, Math.max(0, left / WINDOW_MS[opened])),
    source: opened,
    closesAt,
  };
}

/** "23h 05m", and "6d 23h" from a day on. */
export const windowTimeLeft = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  return hours >= 24
    ? `${Math.floor(hours / 24)}d ${hours % 24}h`
    : `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
};

/** The day it ends, "08/12". */
export const windowEndDay = (
  closesAt: string | null,
  language: string,
): string | null =>
  closesAt &&
  new Date(closesAt).toLocaleDateString(language, {
    day: "2-digit",
    month: "2-digit",
  });
