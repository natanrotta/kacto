import { useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";

import type {
  MarketplaceModel,
  MarketplaceModelDetail,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import type { ModelChoices } from "@/modules/marketplace/hooks/useModelChoices";

import { useEnterOnMount } from "@/design-system/motion";

export interface ModelPreviewProps {
  detail: MarketplaceModelDetail;
  lastApplied?: MarketplaceModel["lastApplied"];
  selection?: {
    choices: ModelChoices;
    group?: string;
  };
}
export function useModelPreviewController({
  detail: { model, parts: plan, lastInstallation },
  lastApplied,
  selection,
}: ModelPreviewProps) {
  const { t } = useTranslation("marketplace");
  const top = useRef<HTMLDivElement>(null);
  useEnterOnMount(top, { y: 8, durationMs: 240 });
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, []);
  const choices = selection?.choices;
  const parts = choices
    ? plan
        .filter(choices.isIn)
        .map((part) =>
          part === choices.own ? { ...part, label: choices.name.trim() } : part,
        )
    : plan;
  const groups = [...new Set(parts.map(({ type }) => type))].map((type) => {
    const items = parts.filter((part) => part.type === type);
    return {
      value: type,
      label: t(`sections.${type}`),
      count: items.length,
      parts: items,
    };
  });
  const [section, setSection] = useState<string>();
  const current = groups.find(({ value }) => value === section) ?? groups[0];
  return {
    model,
    lastInstallation,
    lastApplied,
    selection,
    t,
    top,
    choices,
    parts,
    groups,
    setSection,
    current,
  };
}
