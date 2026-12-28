import { useAuth } from "@/modules/auth";
import { useCallback, useMemo, useState } from "react";
import { Box, Button, Flex } from "@chakra-ui/react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FiMail, FiPlus } from "@/shared/components/icons";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { PageTabs, type PageTabItem } from "@/shared/components/ui/PageTabs";
import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";
import type {
  EmailCampaign,
  EmailTemplate,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { EmailCampaignCreateModal } from "@/modules/email-marketing/presentation/components/EmailCampaignCreateModal";
import { EmailCampaignModal } from "@/modules/email-marketing/presentation/components/EmailCampaignModal";
import { EmailQuotaHeader } from "@/modules/email-marketing/presentation/components/EmailQuotaHeader";
import { EmailTemplateEditor } from "@/modules/email-marketing/presentation/components/EmailTemplateEditor";
import { useCanCreateCampaign } from "@/modules/email-marketing/presentation/hooks/useCanCreateCampaign";
import { useEmailCampaignsLive } from "@/modules/email-marketing/presentation/hooks/useEmailCampaigns";
import { useEmailTemplates } from "@/modules/email-marketing/presentation/hooks/useEmailTemplates";
import { EmailCampaignsPanel } from "@/modules/email-marketing/presentation/components/EmailCampaignsPanel";
import { EmailConnectionPanel } from "@/modules/email-marketing/presentation/components/EmailConnectionPanel";
import { EmailTemplatesPanel } from "@/modules/email-marketing/presentation/components/EmailTemplatesPanel";
import {
  NEW_CAMPAIGN_PARAM,
  TEMPLATE_PARAM,
} from "@/modules/email-marketing/presentation/utils/emailPaths";

const TABS = ["campaigns", "templates", "connection"] as const;
type EmailMarketingTab = (typeof TABS)[number];

/** The campaign open in its modal: `?campanha=<id>`, so a link opens it. */
const CAMPAIGN_PARAM = "campanha";

const isTab = (value: string | null): value is EmailMarketingTab =>
  TABS.includes(value as EmailMarketingTab);

/** E-mail: the campaigns (first), the templates and the MillionSend
 *  connection. The tab is in the URL (`?tab=`), and so is the campaign open
 *  in its modal (`?campanha=`). A link also opens a template in the editor
 *  (`?template=`) or a new campaign with it (`?newCampaign=`). The campaigns
 *  follow the live stream. */
export function EmailMarketingPage() {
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
  const { data: templates } = useEmailTemplates();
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

  return (
    <>
      <PageHeader
        icon={FiMail}
        title={t("page.title")}
        description={t("page.description")}
        actions={
          <Flex align="center" gap="2" wrap="wrap">
            <EmailQuotaHeader />
            {canCreate && tab === "campaigns" ? (
              <Button
                size="sm"
                onClick={openNewCampaign}
                data-cy="email-campaign-new"
              >
                <FiPlus />
                {t("campaigns.new")}
              </Button>
            ) : null}
            {tab === "templates" ? (
              <Button
                size="sm"
                onClick={openNewTemplate}
                data-cy="email-template-new"
              >
                <FiPlus />
                {t("templates.new")}
              </Button>
            ) : null}
          </Flex>
        }
      />
      {/* A list (campaigns, templates) fills the height left and scrolls
          inside; the connection is a form, as tall as it is. */}
      <Box
        mx={PAGE_GUTTER_X_BLEED}
        mt={PAGE_GUTTER_TOP_BLEED}
        pb={isList ? undefined : "10"}
        {...(isList
          ? { display: "flex", flexDirection: "column", flex: "1", minH: "0" }
          : {})}
      >
        <PageTabs
          items={items}
          value={tab}
          onChange={handleTab}
          ariaLabel={t("page.tabs.label")}
          px={PAGE_GUTTER_X}
          isFill={isList}
        >
          <Box
            px={PAGE_GUTTER_X}
            pt={PAGE_GUTTER_TOP}
            {...(isList
              ? {
                  display: "flex",
                  flexDirection: "column",
                  flex: "1",
                  minH: "0",
                }
              : {})}
          >
            {tab === "campaigns" ? (
              <EmailCampaignsPanel
                onOpen={openCampaign}
                onNew={canCreate ? openNewCampaign : undefined}
              />
            ) : tab === "templates" ? (
              <EmailTemplatesPanel
                onOpen={setEditing}
                onNew={openNewTemplate}
              />
            ) : (
              <EmailConnectionPanel />
            )}
          </Box>
        </PageTabs>
      </Box>
      <EmailCampaignModal
        campaignId={campaignId}
        onClose={() => setCampaign(null)}
        onOpenTemplate={openTemplateById}
      />
      {canCreate && (isCreating || isNewCampaignLinked) ? (
        <EmailCampaignCreateModal
          isOpen
          templateId={newCampaignTemplateId ?? undefined}
          onClose={closeNewCampaign}
          onCreated={(campaign) => {
            setCreating(false);
            setCampaign(campaign.id);
          }}
        />
      ) : null}
      {edited !== undefined ? (
        <EmailTemplateEditor
          key={edited?.id ?? "new"}
          template={edited}
          onClose={() => {
            setEditing(undefined);
            setParam(TEMPLATE_PARAM, null);
          }}
        />
      ) : null}
    </>
  );
}
