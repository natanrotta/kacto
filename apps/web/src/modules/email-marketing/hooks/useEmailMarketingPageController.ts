import { useAuth } from "@/modules/auth";
import { useCallback, useMemo, useState } from "react";

import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { type PageTabItem } from "@/design-system/navigation/PageTabs";

import type {
  EmailCampaign,
  EmailTemplate,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useCanCreateCampaign } from "@/modules/email-marketing/hooks/useCanCreateCampaign";
import { useEmailCampaignsLive } from "@/modules/email-marketing/application/queries/useEmailCampaigns";
import { useEmailTemplatesQuery } from "@/modules/email-marketing/application/queries/useEmailTemplates";

import {
  NEW_CAMPAIGN_PARAM,
  TEMPLATE_PARAM,
} from "@/modules/email-marketing/utils/emailPaths";

const TABS = ["campaigns", "templates", "connection"] as const;

type EmailMarketingTab = (typeof TABS)[number];

/** The campaign open in its modal: `?campanha=<id>`, so a link opens it. */
const CAMPAIGN_PARAM = "campanha";

const isTab = (value: string | null): value is EmailMarketingTab =>
  TABS.includes(value as EmailMarketingTab);
export function useEmailMarketingPageController() {
  const { t } = useTranslation("emailMarketing");
  const [params, setParams] = useSearchParams();
  const active = useAuth().user?.active;
  const admin = active?.role === "ADMIN";
  const canCreate = useCanCreateCampaign();
  const requested = params.get("tab");
  const tab: EmailMarketingTab =
    isTab(requested) && (requested !== "connection" || admin)
      ? requested
      : "campaigns";
  const campaignId = params.get(CAMPAIGN_PARAM);
  const [isCreating, setCreating] = useState(false);
  /** `null`: a new template; `undefined`: the editor is closed. */
  const [editing, setEditing] = useState<EmailTemplate | null | undefined>(
    undefined,
  );
  const { data: templates } = useEmailTemplatesQuery();
  const linkedTemplateId = params.get(TEMPLATE_PARAM);
  const newCampaignTemplateId = params.get(NEW_CAMPAIGN_PARAM);
  const isNewCampaignLinked = newCampaignTemplateId !== null;
  const edited =
    editing === undefined
      ? templates?.find((item) => item.id === linkedTemplateId)
      : editing;
  useEmailCampaignsLive();

  // The router does not add up two changes in a row: whatever opens or closes
  // here also ends the link of a new campaign, and "back" does not reopen it.
  const setParam = useCallback(
    (name: string, value: string | null) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete(NEW_CAMPAIGN_PARAM);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: !value || isNewCampaignLinked },
      ),
    [setParams, isNewCampaignLinked],
  );
  const setCampaign = useCallback(
    (id: string | null) => setParam(CAMPAIGN_PARAM, id),
    [setParam],
  );
  const openCampaign = useCallback(
    (campaign: EmailCampaign) => setCampaign(campaign.id),
    [setCampaign],
  );
  const openNewCampaign = useCallback(() => setCreating(true), []);
  const closeNewCampaign = () => {
    setCreating(false);
    setParam(NEW_CAMPAIGN_PARAM, null);
  };
  const openNewTemplate = useCallback(() => setEditing(null), []);
  const openTemplateById = useCallback(
    (templateId: string) => {
      const template = templates?.find((item) => item.id === templateId);
      if (!template) return;
      setCampaign(null);
      setEditing(template);
    },
    [templates, setCampaign],
  );

  const items = useMemo<PageTabItem[]>(
    () => [
      { value: "campaigns", label: t("page.tabs.campaigns") },
      { value: "templates", label: t("page.tabs.templates") },
      ...(admin
        ? [{ value: "connection", label: t("page.tabs.connection") }]
        : []),
    ],
    [t, admin],
  );

  const handleTab = useCallback(
    (value: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value === "campaigns") next.delete("tab");
          else next.set("tab", value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const isList = tab !== "connection";
  return {
    t,
    canCreate,
    tab,
    campaignId,
    isCreating,
    setCreating,
    setEditing,
    newCampaignTemplateId,
    isNewCampaignLinked,
    edited,
    setParam,
    setCampaign,
    openCampaign,
    openNewCampaign,
    closeNewCampaign,
    openNewTemplate,
    openTemplateById,
    items,
    handleTab,
    isList,
  };
}
