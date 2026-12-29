import { useState } from "react";

import { useTranslation } from "react-i18next";
import {
  ROUTING_EVENTS,
  type OperationView,
  type OperationChoice,
  type OperationConfig,
  type RoutingRule,
  type OperationPreview,
} from "@pingo/shared-types";

import { useOperationChangeMutation } from "@/modules/ai-actions/application/mutations/useOperationMutations";
import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";
import { useNotify } from "@/shared/hooks/useNotify";

export function useEditorController({
  agent,
  view: initial,
}: {
  agent?: Agent;
  view: OperationView;
}) {
  const { t } = useTranslation("aiActions"),
    { showSuccess } = useNotify();
  const [draft, setDraft] = useState<OperationConfig | null>(null),
    [token, setToken] = useState<string | null | undefined>();
  const [picked, setPicked] = useState<Record<string, OperationChoice[]>>({});
  function remember(key: string, choice: OperationChoice) {
    setPicked((current) => ({
      ...current,
      [key]: [
        choice,
        ...(current[key] ?? []).filter((item) => item.id !== choice.id),
      ],
    }));
  }
  const view = { ...initial, options: { ...initial.options } };
  for (const [key, extra] of Object.entries(picked))
    view.options[key] = [...(initial.options[key] ?? []), ...extra];
  const config = draft ?? view.config;
  const [preview, setPreview] = useState<OperationPreview>();
  const [target, setTarget] = useState("");
  const change = useOperationChangeMutation();
  const edit = (rules: RoutingRule[]) => {
    setDraft({ ...config, rules });
    setPreview(undefined);
  };
  const done = () => {
    setDraft(null);
    setToken(undefined);
    setPreview(undefined);
    setTarget("");
    showSuccess(t("op.saved"));
  };
  const { t: eventName } = useTranslation("webhooks");
  const activeEvents = agent
    ? Object.entries(agent.hears)
        .filter(([, enabled]) => enabled)
        .map(([event]) => event)
    : [];
  const routed = new Set<string>(ROUTING_EVENTS);
  const stale = config.revision !== view.config.revision;
  const items = config.rules
    .map((rule, index) => ({ rule, index }))
    .filter((x) => x.rule.agentId === agent?.id);
  const byId = (id: string | null) =>
    view.options.agentId?.find((a) => a.id === id)?.name ??
    (agent?.id === id ? agent.name : t("op.none"));
  return {
    agent,
    view,
    remember,
    t,
    draft,
    setDraft,
    token,
    setToken,
    config,
    preview,
    setPreview,
    target,
    setTarget,
    change,
    edit,
    done,
    eventName,
    activeEvents,
    routed,
    stale,
    items,
    byId,
  };
}
