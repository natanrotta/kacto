import { Box } from "@chakra-ui/react";

import { FiSparkles } from "@/design-system/foundations/icons";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { PageTabs } from "@/design-system/navigation/PageTabs";

import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";

import { AgentsTab } from "@/modules/ai-actions/components/AgentsTab";
import { AiActionModal } from "@/modules/ai-actions/components/AiActionModal";
import { HistoryActionsTab } from "@/modules/ai-actions/components/HistoryActionsTab";
import { PendingActionsTab } from "@/modules/ai-actions/components/PendingActionsTab";
import { AGENT_PARAM } from "@/modules/ai-actions/utils/agentPath";

import { useAiActionsPageController } from "@/modules/ai-actions/hooks/useAiActionsPageController";
import type { AiActionsTab } from "@/modules/ai-actions/hooks/useAiActionsPageController";

/**
 * Ações da IA: what waits for the user (first), what the agents did, and the
 * agents. The tab is in the URL (`?tab=`), so a link opens one; the filters
 * of the two lists stay while the tab changes. The action open in the modal
 * is in the URL too (`?action=<id>`), so a link opens it over any tab; an id
 * that cannot be read says so and leaves the URL. `?tab=agents&agent=<id>`
 * opens an agent.
 */
export function AiActionsPage() {
  const {
    t,
    params,
    tab,
    filters,
    applied,
    change,
    clear,
    opened,
    setTab,
    viewHistoryOf,
    dropAgent,
    openAction,
    closeAction,
    items,
  } = useAiActionsPageController();

  return (
    <>
      <PageHeader
        icon={FiSparkles}
        title={t("page.title")}
        description={t("page.description")}
      />
      <Box mx={PAGE_GUTTER_X_BLEED} mt={PAGE_GUTTER_TOP_BLEED} pb="10">
        <PageTabs
          items={items}
          value={tab}
          onChange={(value) => setTab(value as AiActionsTab)}
          ariaLabel={t("page.tabs.label")}
          px={PAGE_GUTTER_X}
        >
          <Box px={PAGE_GUTTER_X} pt={PAGE_GUTTER_TOP}>
            {tab === "pending" ? (
              <PendingActionsTab
                filters={filters}
                applied={applied}
                onFiltersChange={change}
                onFiltersClear={clear}
                onOpen={openAction}
              />
            ) : tab === "history" ? (
              <HistoryActionsTab
                filters={filters}
                applied={applied}
                onFiltersChange={change}
                onFiltersClear={clear}
                onOpen={openAction}
              />
            ) : (
              <AgentsTab
                onViewHistory={viewHistoryOf}
                linkedId={params.get(AGENT_PARAM)}
                onLinkUsed={dropAgent}
              />
            )}
          </Box>
        </PageTabs>
      </Box>

      <AiActionModal action={opened} onClose={closeAction} />
    </>
  );
}
