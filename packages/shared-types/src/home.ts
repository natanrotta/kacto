import type { AssigneeDTO } from "./assignee.js";
import type { AI_ACTION_PENDING_STATUSES } from "./ai-actions.js";
import type { TagColor } from "./contacts.js";

/** Whole 24-hour intervals since the last stage change, as on the board. */
export const STAGE_AGE_DAYS = { warning: 3, critical: 7 } as const;

/** Inclusive calendar dates. Omitting both returns the rolling 30 days. */
export const HOME_MAX_DAYS = 366;
export const HOME_WAIT_DAYS = ["3", "7", "14", "30"] as const;
export interface HomeFilters {
  from?: string;
  to?: string;
  pipelineId?: string;
  assignee?: string;
  /** Only open deals have a current stage and a running wait. */
  stageId?: string;
  minDays?: (typeof HOME_WAIT_DAYS)[number];
  agentId?: string;
}

export interface HomeDealTotalDTO {
  count: number;
  valueCents: number | null;
}

export interface HomeStageDTO extends HomeDealTotalDTO {
  id: string;
  name: string;
  color: TagColor;
  pipelineId: string;
  pipelineName: string;
  /** Mutually exclusive age buckets for all open deals, including those outside the preview. */
  warning: number;
  critical: number;
}

export interface HomeDealDTO {
  id: string;
  stageId: string;
  contactName: string;
  avatarRef: string;
  assignee: AssigneeDTO | null;
  valueCents: number | null;
  enteredAt: string;
}

export interface HomeAgentDTO {
  id: string;
  name: string;
  color: number;
  active: boolean;
  paused: boolean;
  actions: number[];
  pending: number;
}

export interface HomeActionDTO {
  id: string;
  title: string;
  agent: Pick<HomeAgentDTO, "id" | "name" | "color">;
  status: (typeof AI_ACTION_PENDING_STATUSES)[number];
  createdAt: string;
}

export interface HomeCampaignDTO {
  id: string;
  name: string;
  scheduledAt: string;
  recipients: number;
}

/** The requested calendar days, oldest first. A missing module is unavailable
 *  to this seat. Zero means the module is visible and has no activity. */
export interface HomeOverviewDTO {
  days: string[];
  messages?: { received: number; sent: number }[];
  contacts?: { total: number; created: number[] };
  pipeline?: {
    open: number;
    created: HomeDealTotalDTO[];
    won: HomeDealTotalDTO[];
    lost: number[];
    stages: HomeStageDTO[];
    owners: { id: string; name: string }[];
    /** The five longest waits matching the current filters. */
    oldest: HomeDealDTO[];
    asOf: string;
  };
  ai?: { agents: HomeAgentDTO[]; pending: HomeActionDTO[] };
  /** By send date. The open rate uses deliveries, like campaign reports. */
  email?: { sent: number; delivered: number; opened: number }[];
  campaigns?: { total: number; upcoming: HomeCampaignDTO[] };
  devices?: { connected: number; total: number };
  approvedTemplates?: number;
}
