import { z } from "zod";
import { CALENDAR_STATUSES, TAG_COLORS } from "@kacto/shared-types";
import { minutes } from "../../domain/calendar";

const day = z
  .string()
  .regex(/^20\d\d-\d\d-\d\d$/)
  .refine((s) => {
    const dt = new Date(s + "T12:00:00Z");
    return Number.isFinite(dt.getTime()) && dt.toISOString().slice(0, 10) === s;
  });
const id = z.string().uuid();
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const duration = z.number().int().min(1).max(1439);
const slot = {
  day,
  start: clock,
  duration,
  userId: id.nullable(),
  contactId: id.nullish(),
};
const fits = (input: { start: string; duration: number }) =>
  minutes(input.start) + input.duration <= 1440;
export const CheckSchema = z
  .object({ ...slot, eventId: id.optional() })
  .strict()
  .refine(fits);
export const EventFields = {
  ...slot,
  color: z.enum(TAG_COLORS).nullish(),
  title: z.string().trim().min(1).max(160),
  status: z.enum(CALENDAR_STATUSES),
  dealId: id.nullish(),
};
export const EventSchema = z
  .object({
    ...EventFields,
    invite: z.boolean().optional(),
    version: z.number().int().positive().optional(),
  })
  .strict()
  .refine(fits);
const cursor = z.string().max(160).optional();
export const ListSchema = z
  .object({
    from: day,
    to: day,
    userIds: z.array(id).max(200).optional(),
    team: z.boolean().optional(),
    account: z.boolean().optional(),
    contactId: id.optional(),
    cursor,
  })
  .strict()
  .refine(
    (s) =>
      s.from <= s.to && Date.parse(s.to) - Date.parse(s.from) <= 42 * 86400000,
  );
// The MCP list tool keeps its required date range.
export const PanelListSchema = ListSchema.or(
  z.object({ contactId: id, cursor }).strict(),
);
export const AvailabilitySchema = z
  .object({
    day,
    userId: id,
    duration: duration.optional(),
    eventId: id.optional(),
  })
  .strict();
export const MembersSchema = z.object({ cursor: id.optional() }).strict();
export const DeleteEventSchema = z
  .object({ version: z.number().int().positive() })
  .strict();
export const ConfirmationSchema = z
  .object({ token: z.string().regex(/^[a-zA-Z0-9_-]{43}$/) })
  .strict();
const windowSchema = z
  .object({ weekday: z.number().int().min(0).max(6), start: clock, end: clock })
  .strict()
  .refine((w) => w.start < w.end);
export const HoursSchema = z
  .object({
    duration,
    windows: z
      .array(windowSchema)
      .min(1)
      .max(28)
      .refine((rows) =>
        rows.every((w, i) =>
          rows
            .slice(0, i)
            .every(
              (r) =>
                w.weekday !== r.weekday || w.start >= r.end || w.end <= r.start,
            ),
        ),
      ),
  })
  .strict();
export const SettingsSchema = z
  .object({
    scope: z.enum(["personal", "account"]),
    hours: HoursSchema.nullable(),
  })
  .strict()
  .refine((input) => input.hours !== null || input.scope === "personal");
