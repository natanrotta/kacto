import type { AssigneeWindow } from "@shared/util/assignee-page";

// Preserve each list's group order. Only ask the second group for unused slots.
export function assigneeRows(
  win: AssigneeWindow,
  type: "agent" | "user",
  first: boolean,
  used = 0,
) {
  if (
    used >= win.take ||
    (win.kind && win.kind !== type) ||
    (first && win.after && win.after.type !== type)
  )
    return null;
  const after = win.after?.type === type ? win.after : undefined;
  const where = {
    ...(win.id && { id: win.id }),
    ...(after && {
      OR: [
        { name: { gt: after.label } },
        { name: after.label, id: { gt: after.id } },
      ],
    }),
  };
  return { where, take: win.take - used };
}
