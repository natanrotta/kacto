import { useMemo } from "react";

import { useTranslation } from "react-i18next";

import { type TagWithCount } from "@/modules/contacts";
import type { CustomFieldTemplate } from "@/modules/custom-fields";
import type {
  PipelineDetail,
  PipelineWebhook,
  PipelineWebhookTestResult,
} from "@/modules/pipeline/domain/entities/Pipeline";
import {
  samplePayload,
  sampleRequest,
  webhookUrl,
} from "@/modules/pipeline/utils/pipelineWebhooks";

export interface WebhookDetailProps {
  webhook: PipelineWebhook;
  /** The origin it is in: its stages and its group's name. */
  detail: PipelineDetail;
  tags: ReadonlyMap<string, TagWithCount>;
  /** Undefined while they load. */
  templates: CustomFieldTemplate[] | undefined;
  now: number;
  onBack: () => void;
  onToggle: (webhook: PipelineWebhook, isActive: boolean) => void;
  /** Whether this person chooses who gets the leads (an ADMIN). */
  canAssign: boolean;
  /** The last simulation of this webhook, until it is closed. */
  testResult: PipelineWebhookTestResult | null;
  onDismissTest: () => void;
}
export function useWebhookDetailController({
  webhook,
  detail,
  tags,
  templates,
  now,
  onBack,
  onToggle,
  canAssign,
  testResult,
  onDismissTest,
}: WebhookDetailProps) {
  const { t, i18n } = useTranslation("pipeline");
  const url = webhookUrl(webhook.publicId);
  const example = useMemo(
    () =>
      sampleRequest(
        url,
        webhook.token,
        samplePayload(webhook.fields, templates),
      ),
    [url, webhook.token, webhook.fields, templates],
  );
  const isDeal = webhook.mode === "CONTACT_AND_DEAL";
  const stage =
    detail.stages.find((item) => item.id === webhook.stageId) ??
    detail.stages.find((item) => item.kind === "ENTRY");
  return {
    webhook,
    detail,
    tags,
    templates,
    now,
    onBack,
    onToggle,
    canAssign,
    testResult,
    onDismissTest,
    t,
    i18n,
    url,
    example,
    isDeal,
    stage,
  };
}
