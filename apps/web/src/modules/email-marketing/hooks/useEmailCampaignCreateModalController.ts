import { useState } from "react";

import { useTranslation } from "react-i18next";
import { EMAIL_CAMPAIGN_LIMITS } from "@pingo/shared-types";
import type {
  EmailCampaign,
  EmailCampaignAction,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useCreateEmailCampaignMutation } from "@/modules/email-marketing/application/mutations/useEmailCampaignsMutations";

import { useEmailTemplatesQuery } from "@/modules/email-marketing/application/queries/useEmailTemplates";
import {
  emptyCampaign,
  NEW_CAMPAIGN_STEPS,
  stepErrors,
  submitAction,
  toCreateRequest,
  type NewCampaignState,
  type NewCampaignStep,
} from "@/modules/email-marketing/utils/newCampaign";
import { defaultSchedule } from "@/shared/utils/date/scheduleInput";

import { useNotify } from "@/shared/hooks/useNotify";

export interface EmailCampaignCreateModalProps {
  isOpen: boolean;
  /** The template already chosen when it opens. */
  templateId?: string;
  onClose: () => void;
  onCreated: (campaign: EmailCampaign) => void;
}
export function useEmailCampaignCreateModalController({
  isOpen,
  templateId = "",
  onClose,
  onCreated,
}: EmailCampaignCreateModalProps) {
  const { t } = useTranslation("emailMarketing");
  const { showSuccess } = useNotify();
  const [state, setState] = useState<NewCampaignState>(() => ({
    ...emptyCampaign(defaultSchedule()),
    templateId,
  }));
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<Set<NewCampaignStep>>(new Set());
  const {
    data: templates = [],
    isPending: templatesPending,
    isFetching: templatesFetching,
  } = useEmailTemplatesQuery();
  const create = useCreateEmailCampaignMutation();
  const step = NEW_CAMPAIGN_STEPS[index] ?? "config";
  const template =
    templates.find((item) => item.id === state.templateId) ?? null;
  // A template that is gone is as none chosen. One just created may not be in
  // the list until it is read again.
  const checked =
    template || templatesFetching ? state : { ...state, templateId: "" };
  const patch = (next: Partial<NewCampaignState>) =>
    setState((current) => ({ ...current, ...next }));

  const errorsOf = (of: NewCampaignStep) =>
    shown.has(of) ? stepErrors(checked, of) : {};
  const errorText = (code: string | undefined) =>
    code
      ? t(`newCampaign.errors.${code}`, {
          max: EMAIL_CAMPAIGN_LIMITS.maxContactIds,
        })
      : undefined;

  /** Shows the step's problems; `true` when there are none. */
  const check = (of: NewCampaignStep) => {
    const errors = stepErrors(checked, of);
    if (Object.keys(errors).length === 0) return true;
    setShown((current) => new Set(current).add(of));
    return false;
  };
  const goTo = (target: number) => {
    for (let i = 0; i < target; i += 1) {
      const of = NEW_CAMPAIGN_STEPS[i];
      if (of && !check(of)) {
        setIndex(i);
        return;
      }
    }
    setIndex(target);
  };

  const submit = (action: EmailCampaignAction) => {
    const config = stepErrors(checked, "config");
    // A draft needs no schedule yet.
    const isConfigDone =
      action === "draft"
        ? Object.keys(config).every((field) => field === "schedule")
        : check("config");
    if (!isConfigDone) {
      setShown((current) => new Set(current).add("config"));
      setIndex(0);
      return;
    }
    if (!check("contacts")) {
      setIndex(1);
      return;
    }
    create.mutate(toCreateRequest(state, action), {
      onSuccess: (campaign) => {
        showSuccess(t(`newCampaign.created.${action}`));
        onCreated(campaign);
      },
    });
  };

  const isLast = index === NEW_CAMPAIGN_STEPS.length - 1;
  const action = submitAction(state);
  const stepNames = NEW_CAMPAIGN_STEPS.map((name) =>
    t(`newCampaign.steps.${name}`),
  );
  return {
    isOpen,
    onClose,
    t,
    state,
    index,
    setIndex,
    templates,
    templatesPending,
    create,
    step,
    template,
    patch,
    errorsOf,
    errorText,
    goTo,
    submit,
    isLast,
    action,
    stepNames,
  };
}
