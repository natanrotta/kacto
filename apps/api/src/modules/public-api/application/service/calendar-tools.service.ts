import { z } from "zod";
import { PLATFORM_FEATURES } from "@kacto/shared-types";
import type { CalendarUseCase } from "@modules/calendar/application/use-case/calendar.use-case";
import {
  AvailabilitySchema,
  ListSchema,
  MembersSchema,
} from "@modules/calendar/application/dto/calendar.dto";
import { ForbiddenError } from "@shared/error";
import { readTool } from "./read-tool.builder";
import { untrusted } from "./tool-answer";
import { READS } from "./tool-hints";
import {
  record,
  flag,
  text,
  number,
  optional,
  nullable,
  list,
} from "./output-schema";
import type { ToolContext } from "./whatsapp-tools.service";

export function calendarActor({
  accountId,
  agentId,
  modules,
}: {
  accountId: string;
  agentId: string;
  modules: readonly string[];
}) {
  if (!modules.includes("CALENDAR")) throw new ForbiddenError();
  return {
    accountId,
    agentId,
    userId: null,
    admin: false,
    contacts: modules.includes("CONTACTS"),
    pipeline: modules.includes("PIPELINE"),
  };
}
function actor({ agent, access }: ToolContext) {
  if (!agent) throw new ForbiddenError();
  return calendarActor({
    accountId: access.accountId,
    agentId: agent.id,
    modules: access.features ?? PLATFORM_FEATURES,
  });
}
const event = record({
  id: text,
  title: text,
  color: optional(nullable(text)),
  version: number,
  status: text,
  editable: flag,
  day: text,
  start: text,
  duration: number,
  userId: nullable(text),
  userName: nullable(text),
  contactId: optional(nullable(text)),
  contactName: nullable(text),
  hasEmail: flag,
  dealId: optional(nullable(text)),
  invited: flag,
});
const id = { type: "string", format: "uuid" };
const date = { type: "string", description: "YYYY-MM-DD, São Paulo time." };
const cursor = {
  type: "string",
  description: "nextCursor from the last page with these filters.",
};
const read = { hints: READS, requiresAgent: true };
export function createCalendarTools(service: () => CalendarUseCase) {
  return [
    readTool({
      ...read,
      name: "calendar_list",
      title: "List events",
      description:
        "Calendar events for up to 43 days inclusive, in São Paulo time. Defaults to all users and account events. Pass userIds [] for account events alone. Keep the version for changes.",
      properties: {
        from: date,
        to: date,
        userIds: { type: "array", items: id },
        contactId: id,
        account: { type: "boolean" },
        cursor,
      },
      required: ["from", "to"],
      args: ListSchema,
      output: record({ events: list(event), nextCursor: nullable(text) }),
      run: async (args, ctx) =>
        untrusted(await service().list(actor(ctx), args)),
    }),
    readTool({
      ...read,
      name: "calendar_get",
      title: "Get event",
      description:
        "Read one event and its current version. Only events you created are editable.",
      properties: { eventId: id },
      required: ["eventId"],
      args: z.object({ eventId: z.string().uuid() }).strict(),
      output: event,
      run: async ({ eventId }, ctx) =>
        untrusted(await service().get(actor(ctx), eventId)),
    }),
    readTool({
      ...read,
      name: "calendar_members",
      title: "Find calendars",
      description: "List users who have a calendar in this account.",
      properties: { cursor },
      args: MembersSchema,
      output: record({
        members: list(
          record({ id: text, name: text, duration: optional(number) }),
        ),
        nextCursor: nullable(text),
      }),
      run: async ({ cursor }, ctx) =>
        untrusted(await service().members(actor(ctx), cursor)),
    }),
    readTool({
      ...read,
      name: "calendar_availability",
      title: "Find free time",
      description:
        "Open start times in a user's working hours. Duration in minutes. For rescheduling, eventId excludes your event. If full, nextDay is the next day with a slot within 31 days and nextSlots lists its starts.",
      properties: {
        userId: id,
        day: date,
        duration: { type: "integer", minimum: 1, maximum: 1439 },
        eventId: id,
      },
      required: ["day", "userId"],
      args: AvailabilitySchema,
      output: record({
        slots: list(text),
        duration: number,
        nextDay: nullable(text),
        nextSlots: list(text),
      }),
      run: async (args, ctx) =>
        untrusted(await service().availability(actor(ctx), args)),
    }),
  ];
}
