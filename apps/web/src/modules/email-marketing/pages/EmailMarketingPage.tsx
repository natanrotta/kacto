import { Box, Button, Flex } from "@chakra-ui/react";

import { FiMail, FiPlus } from "@/design-system/foundations/icons";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { PageTabs } from "@/design-system/navigation/PageTabs";
import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";

import { EmailCampaignCreateModal } from "@/modules/email-marketing/components/EmailCampaignCreateModal";
import { EmailCampaignModal } from "@/modules/email-marketing/components/EmailCampaignModal";
import { EmailQuotaHeader } from "@/modules/email-marketing/components/EmailQuotaHeader";
import { EmailTemplateEditor } from "@/modules/email-marketing/components/EmailTemplateEditor";

import { EmailCampaignsPanel } from "@/modules/email-marketing/components/EmailCampaignsPanel";
import { EmailConnectionPanel } from "@/modules/email-marketing/components/EmailConnectionPanel";
import { EmailTemplatesPanel } from "@/modules/email-marketing/components/EmailTemplatesPanel";
import { TEMPLATE_PARAM } from "@/modules/email-marketing/utils/emailPaths";
import { useEmailMarketingPageController } from "@/modules/email-marketing/hooks/useEmailMarketingPageController";

/** E-mail: the campaigns (first), the templates and the MillionSend
 *  connection. The tab is in the URL (`?tab=`), and so is the campaign open
 *  in its modal (`?campanha=`). A link also opens a template in the editor
 *  (`?template=`) or a new campaign with it (`?newCampaign=`). The campaigns
 *  follow the live stream. */
export function EmailMarketingPage() {
  const {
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
  } = useEmailMarketingPageController();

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
                onOpen={(row) => setEditing(row.id)}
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
