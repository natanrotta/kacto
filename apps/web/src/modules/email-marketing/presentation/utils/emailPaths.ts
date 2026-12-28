import { ROUTE_PATHS } from "@/app/router/RoutePaths";

/** In the URL of the e-mail page: the template open in the editor. */
export const TEMPLATE_PARAM = "template";
/** In the URL of the e-mail page: the template of a campaign being made. */
export const NEW_CAMPAIGN_PARAM = "newCampaign";

export const emailTemplatesPath = `${ROUTE_PATHS.emailMarketing}?tab=templates`;

export const emailTemplatePath = (id: string) =>
  `${emailTemplatesPath}&${TEMPLATE_PARAM}=${encodeURIComponent(id)}`;

/** Starts a campaign with the template already chosen. */
export const newCampaignPath = (templateId: string) =>
  `${ROUTE_PATHS.emailMarketing}?${NEW_CAMPAIGN_PARAM}=${encodeURIComponent(templateId)}`;
