import { useEffect, useRef } from "react";

import { useTranslation } from "react-i18next";
import { type CustomFieldTemplate } from "@/modules/custom-fields";

import type { PipelineWebhookTestResult } from "@/modules/pipeline/domain/entities/Pipeline";

export interface WebhookTestPanelProps {
  result: PipelineWebhookTestResult;
  /** Undefined while they load. */
  templates: CustomFieldTemplate[] | undefined;
  onDismiss: () => void;
}
export function useWebhookTestPanelController({
  result,
  templates,
  onDismiss,
}: WebhookTestPanelProps) {
  const { t } = useTranslation("pipeline");
  const isRefused = result.error !== null;
  const tone = isRefused ? "error" : "success";
  const ref = useRef<HTMLDivElement>(null);
  // "Enviar teste" sits in the footer, under a detail that may be scrolled:
  // each new result is brought into view.
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [result]);
  const contact = [
    result.contact.name ?? t("webhooks.test.noName"),
    result.contact.phone,
    result.contact.email,
  ]
    .filter(Boolean)
    .join(" · ");
  return { result, templates, onDismiss, t, isRefused, tone, ref, contact };
}
