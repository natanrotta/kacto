import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import { toAgentModel } from "@modules/marketplace/util/agent";
import { CRM_AGENTS } from "./crm-agents";
import { EMAIL_AGENTS } from "./email-agents";
import { SALES_AGENTS } from "./sales-agents";
import { SEGMENT_AGENTS } from "./segment-agents";
import { SERVICE_AGENTS } from "./service-agents";

/** Ready-made agents. Each works by its text and the policy of its profile. */
export const AGENTS: MarketplaceModel[] = [
  ...SALES_AGENTS,
  ...SERVICE_AGENTS,
  ...EMAIL_AGENTS,
  ...CRM_AGENTS,
  ...SEGMENT_AGENTS,
].map(toAgentModel);
