import { container } from "tsyringe";
import { CalendarUseCase } from "@modules/calendar/application/use-case/calendar.use-case";
import { createCalendarActions } from "../../application/action/calendar.action";
import { CONVERSATIONS_ACTIONS } from "@modules/public-api/infrastructure/provider/mcp-runtime";
import {
  CHANNELS_ACTIONS,
  CONTACTS_ACTIONS,
  DEALS_ACTIONS,
  EMAIL_ACTIONS,
  MARKETPLACE_ACTIONS,
  SCHEDULED_MESSAGES_ACTIONS,
} from "./agent-action-groups";
import type { AgentAction } from "@modules/public-api/application/action/agent-action";

/** Every write an agent can ask for, in the order of the policy screen. */
export const AGENT_ACTIONS: readonly AgentAction[] = [
  ...CONVERSATIONS_ACTIONS,
  ...createCalendarActions(() => container.resolve(CalendarUseCase)),
  ...SCHEDULED_MESSAGES_ACTIONS,
  ...CONTACTS_ACTIONS,
  ...DEALS_ACTIONS,
  ...EMAIL_ACTIONS,
  ...CHANNELS_ACTIONS,
  ...MARKETPLACE_ACTIONS,
];
