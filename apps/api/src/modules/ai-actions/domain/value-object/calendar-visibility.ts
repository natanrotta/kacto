// Calendar approvals can name a personal appointment and its recipient.
// Only calendar administrators and the originating MCP connection may see them.
export type CalendarAccess = false | { contacts: boolean; pipeline: boolean };
export function calendarAccess(features: readonly string[]): CalendarAccess {
  return (
    features.includes("CALENDAR") && {
      contacts: features.includes("CONTACTS"),
      pipeline: features.includes("PIPELINE"),
    }
  );
}
export function canReadAction(
  action: { kind: string; contactId?: string | null; dealId?: string | null },
  access: CalendarAccess = false,
) {
  if (action.kind !== "calendar_manage" && action.kind !== "calendar_invite")
    return true;
  if (!access) return false;
  if (
    (action.kind === "calendar_invite" || action.contactId) &&
    !access.contacts
  )
    return false;
  return !action.dealId || access.pipeline;
}
