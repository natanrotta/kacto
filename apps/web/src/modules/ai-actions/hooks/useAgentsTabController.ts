import { useEffect, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";

import { useAgentsListQuery } from "@/modules/ai-actions/application/queries/useAgents";
import { useUpdateAgentMutation } from "@/modules/ai-actions/application/mutations/useAgentsMutations";

export interface AgentsTabProps {
  /** "Ver histórico": Histórico narrowed to what this agent did. */
  onViewHistory: (agent: Agent) => void;
  /** The agent of a link, to open as soon as it is read. */
  linkedId: string | null;
  /** It was opened, or does not exist: the link is spent. */
  onLinkUsed: () => void;
}
export function useAgentsTabController({
  onViewHistory,
  linkedId,
  onLinkUsed,
}: AgentsTabProps) {
  const { t } = useTranslation("aiActions");
  const { showSuccess, showError } = useNotify();
  const agentsQuery = useAgentsListQuery();
  const updateAgent = useUpdateAgentMutation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [search, setSearch] = useState("");
  // `undefined`: closed. `null`: a new agent.
  const [editing, setEditing] = useState<Agent | null | undefined>(undefined);
  const [turningOff, setTurningOff] = useState<Agent | null>(null);

  const agents = useMemo(() => agentsQuery.data ?? [], [agentsQuery.data]);
  const linked = linkedId
    ? agents.find(({ id }) => id === linkedId)
    : undefined;
  // One just made may not be in the list of before: it waits for the new one.
  const isLinkBroken =
    linkedId !== null &&
    !linked &&
    agentsQuery.isSuccess &&
    !agentsQuery.isFetching;
  useEffect(() => {
    if (linked) setEditing(linked);
    else if (isLinkBroken) showError(null, t("agents.notFound"));
    else return;
    onLinkUsed();
  }, [linked, isLinkBroken, onLinkUsed, showError, t]);
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return agents;
    return agents.filter(
      ({ name, key }) =>
        name.toLowerCase().includes(query) || key.includes(query),
    );
  }, [agents, search]);
  return {
    onViewHistory,
    t,
    showSuccess,
    showError,
    agentsQuery,
    updateAgent,
    settingsOpen,
    setSettingsOpen,
    search,
    setSearch,
    editing,
    setEditing,
    turningOff,
    setTurningOff,
    agents,
    rows,
  };
}
