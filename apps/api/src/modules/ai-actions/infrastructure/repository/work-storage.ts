import {
  type AgentWorkSubjectType,
  type PlatformFeature,
} from "@kacto/shared-types";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import { EventReader } from "@modules/activity/domain/value-object/event-reader";
import {
  type AgentWorkState,
  OUT_STATUSES,
  WAITING_STATUSES,
  type WorkSubject,
} from "@modules/ai-actions/domain/value-object/agent-dispatch";

/** Events of a work on the screen. */
const SHOWN_EVENTS = 5;

/** Actions of a work on the screen. */
const SHOWN_ACTIONS = 20;

/** Taken and not finished this many times, it is given up. */
export const MAX_TAKES = 3;

export const TOO_OLD_MS = 7 * 24 * 60 * 60 * 1000;

export const OPEN: AgentWorkState[] = [...WAITING_STATUSES, ...OUT_STATUSES];

export const withEvents = {
  events: {
    select: {
      event: {
        select: { id: true, type: true, payload: true, occurred_at: true },
      },
    },
    orderBy: [{ event: { seq: "asc" } }, { event: { ordinal: "asc" } }],
    take: SHOWN_EVENTS,
  },
  actions: {
    select: { id: true, title: true, status: true },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    take: SHOWN_ACTIONS,
  },
} satisfies Prisma.agent_workInclude;

export type WorkRow = Prisma.agent_workGetPayload<{
  include: typeof withEvents;
}>;

export const deliveryEventId = (
  row: Pick<WorkRow, "id" | "subject_type" | "subject_id">,
): string =>
  row.subject_type === "action" ? `${row.subject_id}:decided` : row.id;

/** A work is of who reads something of what it tells. The answer to a request
 *  is its agent's. */
export const readableBy = (modules: readonly PlatformFeature[]): Prisma.Sql => {
  const { types, channels } = new EventReader(modules);
  return Prisma.sql`(subject_type = 'action'
    OR event_types && ${[...types]}::text[] AND CASE subject_type
      WHEN 'chat' THEN EXISTS (
        SELECT 1 FROM chat c
        WHERE c.id = subject_id AND c.type::text = ANY(${[...channels]}::text[]))
      WHEN 'device' THEN EXISTS (
        SELECT 1 FROM device d
        WHERE d.id = subject_id AND d.type::text = ANY(${[...channels]}::text[]))
      ELSE true END)`;
};

/** The columns keep what the CHECKs allow. */
export const subjectOf = (row: {
  subject_type: string;
  subject_id: string;
}): WorkSubject => ({
  type: row.subject_type as AgentWorkSubjectType,
  id: row.subject_id,
});

export async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    throw mapPrismaError(error);
  }
}
