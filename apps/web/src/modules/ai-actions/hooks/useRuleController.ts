import { useContext } from "react";

import { useTranslation } from "react-i18next";
import {
  readableEventTypes,
  type OperationView,
  type OperationChoice,
  type RoutingRule,
} from "@pingo/shared-types";
import { FeatureContext } from "@/core/access/FeatureContext";

import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";

export interface RuleProps {
  remember: (key: string, choice: OperationChoice) => void;
  rule: RoutingRule;
  view: OperationView;
  agent: Agent;
  update: (next: RoutingRule) => void;
  remove: () => void;
}
export function useRuleController({
  rule: r,
  remember,
  view,
  agent,
  update,
  remove,
}: RuleProps) {
  const { t } = useTranslation("aiActions"),
    { t: eventName } = useTranslation("webhooks");
  const features = useContext(FeatureContext);
  const readable = readableEventTypes(features, true);
  const patch = (fields: Partial<RoutingRule>) => update({ ...r, ...fields });
  return {
    r,
    view,
    agent,
    update,
    remove,
    t,
    eventName,
    features,
    readable,
    patch,
    remember,
  };
}
