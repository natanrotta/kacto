import type { AssignedPayloadDTO, AssigneeDTO } from "@pingo/shared-types";
import { type Actor, type AssigneeTarget, isSelfAssignment } from "./actor";

export const assigneeTarget = (assignee: AssigneeDTO | null): AssigneeTarget =>
  assignedTo(
    assignee?.type === "user" ? assignee.id : null,
    assignee?.type === "agent" ? assignee.id : null,
  );

/** What the log keeps of who had something: the name of the moment. The
 *  user's illustration is read live, so it is not copied. */
const snapshotOf = (assignee: AssigneeDTO | null): AssigneeDTO | null =>
  assignee?.type === "user"
    ? { type: "user", id: assignee.id, name: assignee.name }
    : assignee;

/** A deal or a chat that went from one to the other; `taken` when who did it
 *  took it for itself. */
export function assignedPayload(
  actor: Actor,
  to: AssigneeDTO | null,
  from: AssigneeDTO | null,
): AssignedPayloadDTO {
  return {
    to: snapshotOf(to),
    from: snapshotOf(from),
    taken: isSelfAssignment(actor, assigneeTarget(to)),
  };
}

export const assignedTo = (
  userId: string | null,
  agentId: string | null,
): AssigneeTarget =>
  agentId
    ? { type: "agent", agentId }
    : userId
      ? { type: "user", userId }
      : null;
