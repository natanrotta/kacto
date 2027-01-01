import { z } from "zod";
import {
  CALENDAR_STATUSES,
  type CalendarEventInput,
} from "@kacto/shared-types";
import {
  EventFields,
  EventSchema,
} from "@modules/calendar/application/dto/calendar.dto";
import type { CalendarUseCase } from "@modules/calendar/application/use-case/calendar.use-case";
import {
  ConflictError,
  ForbiddenError,
  ErrorCodes,
  BadRequestError,
} from "@shared/error";
import { calendarActor } from "../service/calendar-tools.service";
import { ADDS, SETS, SENDS, REMOVES } from "../service/tool-hints";
import { type ActionContext, defineAction } from "./agent-action";
const ref = {
  eventId: z.string().uuid(),
  version: z.number().int().positive(),
};
const id = { type: "string", format: "uuid" };
const target = { eventId: id, version: { type: "integer", minimum: 1 } };
const time = {
  day: EventFields.day,
  start: EventFields.start,
  duration: EventFields.duration,
};
const timing = {
  day: { type: "string", description: "YYYY-MM-DD in São Paulo" },
  start: { type: "string", description: "HH:mm in São Paulo" },
  duration: {
    type: "integer",
    minimum: 1,
    maximum: 1439,
    description: "Minutes, ending by midnight.",
  },
};
const title = { type: "string", minLength: 1, maxLength: 160 };
const link = { type: ["string", "null"], format: "uuid" };
const status = { type: "string", enum: [...CALENDAR_STATUSES] };
const operations = [
  {
    name: "calendar_create",
    title: "Create event",
    description:
      "Book a user or set userId to null for an account event. Personal overlaps are rejected. Contact overlap only warns. No invitation is sent.",
    hints: ADDS,
    properties: {
      ...timing,
      title,
      userId: link,
      contactId: link,
      dealId: link,
    },
    required: ["title", "userId", "day", "start", "duration"],
    args: z
      .object({
        ...time,
        title: EventFields.title,
        userId: EventFields.userId,
        contactId: EventFields.contactId,
        dealId: EventFields.dealId,
      })
      .strict(),
  },
  {
    name: "calendar_update",
    title: "Edit event",
    description:
      "Rename your event. Editing invalidates any pending invitation.",
    hints: SETS,
    properties: { ...target, title },
    required: ["eventId", "version", "title"],
    args: z.object({ ...ref, title: EventFields.title }).strict(),
  },
  {
    name: "calendar_reschedule",
    title: "Move event",
    description:
      "Change date, time and duration together. This invalidates any invitation. Use calendar_notify separately.",
    hints: SETS,
    properties: { ...target, ...timing },
    required: ["eventId", "version", "day", "start", "duration"],
    args: z.object({ ...ref, ...time }).strict(),
  },
  {
    name: "calendar_status",
    title: "Set event status",
    description:
      "Manually change the event status. Only scheduled events can be invited.",
    hints: SETS,
    properties: { ...target, status },
    required: ["eventId", "version", "status"],
    args: z.object({ ...ref, status: EventFields.status }).strict(),
  },
  {
    name: "calendar_cancel",
    title: "Cancel event",
    description: "Cancel your event and free its time without emailing anyone.",
    hints: REMOVES,
    properties: target,
    required: ["eventId", "version"],
    args: z.object(ref).strict(),
  },
  {
    name: "calendar_notify",
    title: "Invite contact",
    description:
      "Send the linked contact a confirmation email for a future scheduled event. Replaces any previous invitation.",
    hints: SENDS,
    properties: target,
    required: ["eventId", "version"],
    args: z
      .object({ ...ref, recipient: z.string().length(64).optional() })
      .strict(),
  },
];
export function createCalendarActions(service: () => CalendarUseCase) {
  return operations.map((operation) => {
    const invite = operation.name === "calendar_notify";
    async function resolve(
      args: z.infer<typeof operation.args>,
      context: ActionContext,
    ): Promise<{ input: CalendarEventInput; id?: string }> {
      const actor = calendarActor(context);
      if (!("eventId" in args))
        return { input: EventSchema.parse({ ...args, status: "scheduled" }) };
      const { eventId, version, ...values } = args;
      const { recipient, ...changes } =
        values as Partial<CalendarEventInput> & { recipient?: string };
      if (recipient && (!invite || !context.isApproved))
        throw new BadRequestError();
      if (invite && context.isApproved && !recipient)
        throw new BadRequestError();
      const current = await service().get(actor, eventId);
      if (!current.editable) throw new ForbiddenError();
      if (current.version !== version)
        throw new ConflictError(
          "Event changed",
          undefined,
          ErrorCodes.CALENDAR_CHANGED,
        );
      if (
        invite &&
        (!actor.contacts || !current.hasEmail || current.status !== "scheduled")
      )
        throw new BadRequestError();
      const { title, day, start, duration, userId, contactId, dealId, status } =
        current;
      return {
        id: eventId,
        input: EventSchema.parse({
          title,
          day,
          start,
          duration,
          userId,
          contactId,
          dealId,
          status: operation.name === "calendar_cancel" ? "cancelled" : status,
          ...changes,
          version,
          invite,
        }),
      };
    }
    return defineAction<typeof operation.args, unknown>({
      ...operation,
      plan: async (args, ctx) => {
        const { id, input } = await resolve(args, ctx);
        const {
          userId,
          contactId,
          dealId,
          day,
          start,
          duration,
          title,
          status,
        } = input;
        if (dealId && !ctx.modules.includes("PIPELINE"))
          throw new ForbiddenError();
        const check = await service().check(calendarActor(ctx), {
          day,
          start,
          duration,
          userId,
          contactId,
          eventId: id,
        });
        if (check.occupied && status !== "cancelled")
          throw new ConflictError(
            "Already booked",
            undefined,
            ErrorCodes.CALENDAR_OCCUPIED,
          );
        const kind = invite ? "calendar_invite" : "calendar_manage";
        const recipient =
          invite && id
            ? await service().recipient(calendarActor(ctx), id)
            : undefined;
        if (
          recipient &&
          ctx.isApproved &&
          (!("recipient" in args) || args.recipient !== recipient.fingerprint)
        )
          throw new ConflictError(
            "Recipient changed",
            undefined,
            ErrorCodes.CALENDAR_CHANGED,
          );
        return {
          kind,
          contactId,
          dealId,
          title: ctx.t("calendar." + operation.name),
          body: {
            version: 1,
            blocks: [
              {
                type: "text",
                text: [
                  title,
                  day,
                  start,
                  duration + " min",
                  ctx.t("calendar." + status),
                  userId ? check.userName : ctx.t("calendar.account"),
                ]
                  .filter(Boolean)
                  .join(" · "),
              },
              ...(recipient
                ? [
                    {
                      type: "fields" as const,
                      items: [
                        {
                          label: ctx.t("calendar.email"),
                          value: recipient.email,
                          isUserOnly: true as const,
                        },
                      ],
                    },
                  ]
                : []),
            ],
          },
          ...(recipient && {
            frozenArgs: { ...args, recipient: recipient.fingerprint },
          }),
        };
      },
      execute: async (args, ctx) => {
        const { id, input } = await resolve(args, ctx);
        const result = await service().save(
          calendarActor(ctx),
          input,
          id,
          undefined,
          "recipient" in args && typeof args.recipient === "string"
            ? args.recipient
            : undefined,
        );
        // A replay never returns cached customer data after access changes.
        return {
          id: result.event.id,
          version: result.event.version,
          status: result.event.status,
          invitation: result.invitation,
          contactBusy: result.contactBusy,
        };
      },
    });
  });
}
