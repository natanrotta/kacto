import { randomUUID } from "node:crypto";
import { agentOrigin } from "@modules/activity/domain/value-object/actor";
import type { CalendarUseCase } from "@modules/calendar/application/use-case/calendar.use-case";
import {
  digest,
  prepareInvitation,
} from "@modules/calendar/application/service/calendar-invite";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { allowsTool } from "../service/tool-features";
import { createCalendarActions } from "./calendar.action";

const ctx = {
  accountId: randomUUID(),
  agentId: randomUUID(),
  modules: [
    "PUBLIC_API",
    "MCP",
    "AI_ACTIONS",
    "CALENDAR",
    "CONTACTS",
    "PIPELINE",
  ],
  t: (s: string) => s,
};
const args = { eventId: randomUUID(), version: 1 };
const event = {
  id: args.eventId,
  version: 1,
  userId: randomUUID(),
  contactId: randomUUID(),
  dealId: randomUUID(),
  title: "Demo",
  day: "2090-05-02",
  start: "10:00",
  duration: 30,
  editable: true,
  status: "scheduled" as const,
  hasEmail: true,
};
const email = "ana@example.com";
function setup() {
  const get = vi.fn().mockResolvedValue(event);
  const save = vi
    .fn()
    .mockResolvedValue({ event, invitation: "none", contactBusy: false });
  const recipient = vi
    .fn()
    .mockResolvedValue({ email, fingerprint: digest(email) });
  const check = vi
    .fn()
    .mockResolvedValue({ occupied: false, contactBusy: true });
  const actions = createCalendarActions(
    () => ({ get, save, check, recipient }) as unknown as CalendarUseCase,
  );
  const action = (name: string) => actions.find((a) => a.name === name)!;
  return { get, check, save, recipient, action };
}
describe("MCP calendar operations", () => {
  it("requires the module for every operation and independent consent for mail", () => {
    const { action } = setup();
    expect(allowsTool(ctx.modules, "calendar_notify", false)).toBe(true);
    expect(
      allowsTool(
        ["PUBLIC_API", "MCP", "CALENDAR", "AI_ACTIONS"],
        "calendar_notify",
        false,
      ),
    ).toBe(false);
    expect(
      allowsTool(["PUBLIC_API", "MCP", "CONTACTS"], "calendar_get", true),
    ).toBe(false);
    expect(
      action("calendar_create").args.safeParse({
        title: event.title,
        day: event.day,
        start: event.start,
        duration: 30,
        userId: null,
        invite: true,
      }).success,
    ).toBe(false);
  });
  it("includes linked records in ownership checks and keeps cached receipts minimal", async () => {
    const { action, save } = setup();
    const cancel = action("calendar_cancel");
    expect(await cancel.plan(args, ctx)).toMatchObject({
      kind: "calendar_manage",
      title: "calendar.calendar_cancel",
      contactId: event.contactId,
      dealId: event.dealId,
    });
    expect(
      await cancel.execute(args, { ...ctx, origin: agentOrigin(ctx.agentId) }),
    ).toEqual({
      id: event.id,
      version: 1,
      status: "scheduled",
      invitation: "none",
      contactBusy: false,
    });
    expect(save.mock.calls[0]?.[1]).toMatchObject({
      status: "cancelled",
      invite: false,
    });
  });
  it("refuses a different creator or stale version on approval", async () => {
    const { get, action } = setup();
    const cancel = action("calendar_cancel");
    get.mockResolvedValueOnce({ ...event, editable: false });
    await expect(cancel.plan(args, ctx)).rejects.toThrow(ForbiddenError);
    get.mockResolvedValueOnce({ ...event, version: 2 });
    await expect(
      cancel.plan(args, { ...ctx, isApproved: true }),
    ).rejects.toMatchObject({ code: ErrorCodes.CALENDAR_CHANGED });
  });
  it("freezes the recipient through approval and checks again before queuing", async () => {
    const { recipient, action } = setup();
    const notify = action("calendar_notify");
    const plan = await notify.plan(args, ctx);
    expect(plan.frozenArgs).toEqual({ ...args, recipient: digest(email) });
    const frozen = notify.args.parse(plan.frozenArgs);
    await expect(notify.plan(frozen, ctx)).rejects.toThrow();
    recipient.mockResolvedValue({
      email: "other@example.com",
      fingerprint: digest("other@example.com"),
    });
    await expect(
      notify.plan(frozen, { ...ctx, isApproved: true }),
    ).rejects.toMatchObject({ code: ErrorCodes.CALENDAR_CHANGED });
    const prepare = prepareInvitation(
      event,
      "https://example.com",
      { send: vi.fn() },
      "pt-BR",
      digest(email),
    );
    expect(() => prepare("other@example.com", "Team", null)).toThrow();
  });
});
