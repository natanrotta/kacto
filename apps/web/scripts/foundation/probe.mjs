import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useAgentWorksInfiniteQuery,
  useWorkEventsInfiniteQuery,
  useWorkExecutionsInfiniteQuery,
  useWorkAttemptsInfiniteQuery,
} from "../../src/modules/ai-actions/application/queries/useAgentWorks";
import {
  useAiActionsListInfiniteQuery,
  useOpenHandoffQuery,
} from "../../src/modules/ai-actions/application/queries/useAiActions";
import { useTeamInfiniteQuery } from "../../src/modules/team/application/queries/useTeam";
import { useContactDealsInfiniteQuery } from "../../src/modules/contacts/application/queries/useContactDeals";
import { useContactImportHistoryInfiniteQuery } from "../../src/modules/contacts/application/queries/useContactImports";
import { useEmailRecipientsInfiniteQuery } from "../../src/modules/email-marketing/application/queries/useEmailCampaigns";
import { useKnowledgeQuery } from "../../src/modules/knowledge/application/queries/useKnowledge";

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
function Probe() {
  const queries = [
    useAgentWorksInfiniteQuery("agent"),
    useWorkEventsInfiniteQuery("agent", "work"),
    useWorkExecutionsInfiniteQuery("agent", "work"),
    useWorkAttemptsInfiniteQuery("agent", "work"),
    useAiActionsListInfiniteQuery("pending", {}),
    useTeamInfiniteQuery({ id: "demo" }, "").list,
    useContactDealsInfiniteQuery("contact"),
    useContactImportHistoryInfiniteQuery(),
    useEmailRecipientsInfiniteQuery("campaign", null),
  ];
  const handoff = useOpenHandoffQuery({ chatId: "chat" });
  const knowledge = useKnowledgeQuery("demo");
  window.batch = { queries, knowledge, handoff };
  return null;
}
createRoot(document.getElementById("root")).render(
  h(QueryClientProvider, { client }, h(Probe)),
);
