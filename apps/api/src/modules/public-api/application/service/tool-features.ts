import {
  canUseMarketplaceKind,
  isFeatureActive,
  MARKETPLACE_KINDS,
  normalizeSeatFeatures,
  type PlatformFeature,
  readableEventTypes,
} from "@kacto/shared-types";
import { connectionSeat } from "./marketplace-seat";

// These tools aggregate across channels. Until the projection accepts a
// channel filter, only offer it when the entire set is authorized.
const channels: PlatformFeature[] = [
  "WHATSAPP_QR",
  "WHATSAPP_OFFICIAL",
  "INSTAGRAM",
];
const inbox: PlatformFeature[] = ["INBOX", ...channels];
const rules: Record<string, PlatformFeature[]> = {};
allow(
  ["AI_ACTIONS"],
  "operation_get operation_resolve operation_simulate operation_apply operation_rollback operation_preview operation_patch operation_history agents_create agents_update",
);
function allow(features: PlatformFeature[], names: string) {
  for (const name of names.split(" ")) rules[name] = features;
}
allow(
  ["EMAIL_MARKETING"],
  "email_campaigns_cancel email_campaigns_create email_campaigns_pause email_campaigns_resume email_campaigns_schedule email_campaigns_start email_templates_create email_templates_delete email_templates_send_test email_templates_update email_campaigns_get email_campaigns_list email_templates_list reports_email_campaigns",
);
allow(
  ["CONTACTS"],
  "contacts_link_template contacts_set_fields contacts_get contacts_list contacts_history contacts_create contacts_delete contacts_update",
);
allow(
  ["CALENDAR"],
  "calendar_list calendar_get calendar_members calendar_availability calendar_create calendar_update calendar_reschedule calendar_status calendar_cancel",
);
allow(["CALENDAR", "CONTACTS"], "calendar_notify");
allow(["CONTACT_IMPORTS"], "contacts_import");
allow(["CONTACTS", "TAGS"], "contacts_tag contacts_untag");
allow(["TAGS"], "tags_create tags_delete tags_update tags_list");
allow(
  ["AI_ACTIONS"],
  "work_evaluation work_record_usage reports_efficiency agents_list agents_get my_instructions actions_get actions_list actions_cancel work_next work_done work_events work_list work_attempts work_executions reports_agent_work reports_team",
);
allow(
  ["PIPELINE"],
  "deals_link_template deals_set_fields deals_assign deals_claim deals_create deals_delete deals_move deals_set_status deals_update pipeline_groups_create pipelines_create pipelines_save_stages deals_get deals_history deals_notes_list deals_list deals_lost_reasons deals_notes_add pipelines_list reports_pipeline reports_stage_time",
);
allow(
  ["PIPELINE", "CONTACTS"],
  "reports_conversion contacts_deals deals_import",
);
allow(["TEMPLATES"], "templates_sync templates_list");
allow(
  ["INSTAGRAM_INTERACTIONS"],
  "instagram_interactions instagram_replies instagram_reply",
);
allow(
  inbox,
  "chats_dismiss chats_handoff chats_mark_read chats_start chats_get chats_waiting messages_delete messages_send media_download updates_get",
);
allow(
  ["SCHEDULED_MESSAGES", ...inbox],
  "messages_schedule scheduled_messages_cancel scheduled_messages_list scheduled_messages_update",
);
const scopedDevices = new Set([
  "devices_list",
  "devices_capabilities",
  "devices_stats",
]);
const scopedInbox = new Set([
  "chats_list",
  "chats_transcript",
  "messages_list",
  "messages_search",
  "messages_status",
  "reports_response_time",
  "reports_unanswered",
]);

allow(["DEVICES", "WHATSAPP_QR"], "devices_disconnect devices_list_groups");
allow(["DEVICES", "DEVICE_WEBHOOKS", ...channels], "devices_update_webhooks");
allow(["MCP"], "knowledge_search");
allow(["AI_ACTIONS", "INBOX", "WHATSAPP_QR"], "work_simulate_reply");
allow(["AI_ACTIONS", "PIPELINE", ...inbox], "my_work");
export const allowsContextOverview = (keys: readonly string[]) =>
  ["PIPELINE", "CONTACTS", ...inbox].every((key) => keys.includes(key));
export const overviewTools = [
  "devices_list",
  "pipelines_list",
  "tags_list",
  "templates_list",
  "agents_list",
] as const;
export function allowsTool(
  keys: readonly string[],
  name: string,
  readOnly: boolean,
): boolean {
  if (
    !isFeatureActive(keys, "MCP") ||
    (!readOnly && !keys.includes("AI_ACTIONS"))
  )
    return false;
  if (scopedDevices.has(name) || scopedInbox.has(name)) {
    return (
      isFeatureActive(keys, scopedDevices.has(name) ? "DEVICES" : "INBOX") &&
      channels.some((key) => isFeatureActive(keys, key))
    );
  }
  if (name === "context_get")
    return (
      keys.includes("CONTACTS") ||
      keys.includes("PIPELINE") ||
      allowsTool(keys, "chats_list", true)
    );
  if (name === "contacts_chats")
    return (
      isFeatureActive(keys, "CONTACTS") && allowsTool(keys, "chats_list", true)
    );
  if (name === "account_overview")
    return overviewTools.some((tool) => allowsTool(keys, tool, true));
  // Templates, like the settings panel, are shared by both CRM modules.
  if (
    name === "bulk_operations_get" ||
    name === "custom_field_templates_create" ||
    name === "custom_field_templates_list"
  ) {
    return (
      isFeatureActive(keys, "CONTACTS") || isFeatureActive(keys, "PIPELINE")
    );
  }
  // Any kind of model is enough; each one asks for its own module.
  if (name.startsWith("marketplace_models_")) {
    const seat = connectionSeat(keys);
    return MARKETPLACE_KINDS.some((kind) => canUseMarketplaceKind(kind, seat));
  }
  // The log of the account gives what the modules of the connection show.
  if (name === "events_list")
    return readableEventTypes(normalizeSeatFeatures(keys)).length > 0;
  return (
    Object.hasOwn(rules, name) &&
    rules[name]!.every((key) => isFeatureActive(keys, key))
  );
}
