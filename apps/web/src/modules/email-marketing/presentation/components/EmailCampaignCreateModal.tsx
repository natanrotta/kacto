import { FieldError } from "@/shared/components/forms/FieldError";
import { FIELD_HEIGHT } from "@pingo/theme";
import { useMemo, useState } from "react";
import { Button, Flex, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { EMAIL_CAMPAIGN_LIMITS } from "@pingo/shared-types";
import type {
  EmailCampaign,
  EmailCampaignAction,
  EmailTemplate,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { CampaignReviewStep } from "@/modules/email-marketing/presentation/components/CampaignReviewStep";
import { CampaignAudiencePicker } from "@/modules/email-marketing/presentation/components/CampaignAudiencePicker";
import { EmailTemplateSelect } from "@/modules/email-marketing/presentation/components/EmailTemplateSelect";
import { ScheduleFields } from "@/shared/components/forms/ScheduleFields";
import { useCreateEmailCampaign } from "@/modules/email-marketing/presentation/hooks/useEmailCampaigns";
import { useEmailConnection } from "@/modules/email-marketing/presentation/hooks/useEmailConnection";
import { useEmailTemplates } from "@/modules/email-marketing/presentation/hooks/useEmailTemplates";
import {
  emptyCampaign,
  NEW_CAMPAIGN_STEPS,
  quickSchedules,
  stepErrors,
  submitAction,
  toCreateRequest,
  type NewCampaignState,
  type NewCampaignStep,
} from "@/modules/email-marketing/presentation/utils/newCampaign";
import { defaultSchedule } from "@/shared/utils/scheduleInput";
import { FormField } from "@/shared/components/forms/FormField";
import { FiCalendar, FiSend } from "@/shared/components/icons";
import { AppModal } from "@/shared/components/ui/AppModal";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { Stepper } from "@/shared/components/ui/Stepper";
import { useNotify } from "@/shared/hooks/useNotify";

interface EmailCampaignCreateModalProps {
  isOpen: boolean;
  /** The template already chosen when it opens. */
  templateId?: string;
  onClose: () => void;
  onCreated: (campaign: EmailCampaign) => void;
}

/**
 * A new campaign in three steps: its name, template and when it goes out;
 * who gets it; and a summary with the e-mail as it is sent. A draft can be
 * saved from any step once it has a name, a template and a contact.
 * Rendered only while open, so each opening starts blank.
 */
export function EmailCampaignCreateModal({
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
  } = useEmailTemplates();
  const create = useCreateEmailCampaign();
  const step = NEW_CAMPAIGN_STEPS[index] ?? "config";
  const template = templates.find((item) => item.id === state.templateId) ?? null;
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
      ? t(`newCampaign.errors.${code}`, { max: EMAIL_CAMPAIGN_LIMITS.maxContactIds })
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
  const stepNames = NEW_CAMPAIGN_STEPS.map((name) => t(`newCampaign.steps.${name}`));

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("newCampaign.title")}
      size="xl"
      scrollBehavior="inside"
      isBodyFill
      allowOverflow={step === "config"}
      footerLeft={
        <Button
          variant="outline"
          onClick={() => submit("draft")}
          loading={create.isPending && create.variables?.action === "draft"}
          disabled={create.isPending}
          data-cy="email-campaign-save-draft"
        >
          {t("newCampaign.saveDraft")}
        </Button>
      }
      cancelActionLabel={index > 0 ? t("newCampaign.back") : undefined}
      onCancelAction={index > 0 ? () => setIndex(index - 1) : undefined}
      primaryActionLabel={
        isLast ? t(`newCampaign.submit.${action}`) : t("newCampaign.continue")
      }
      primaryActionIcon={
        isLast ? action === "schedule" ? <FiCalendar /> : <FiSend /> : undefined
      }
      submitOnEnter
      onPrimaryAction={() => (isLast ? submit(action) : goTo(index + 1))}
      isPrimaryLoading={create.isPending && create.variables?.action !== "draft"}
      isPrimaryDisabled={create.isPending}
    >
      <Stack gap="5" flex="1" minH="0" data-cy="email-campaign-create">
        <Stepper
          steps={stepNames}
          current={index}
          ariaLabel={t("newCampaign.stepsLabel")}
          onStepClick={setIndex}
        />
        {step === "config" ? (
          <ConfigStep
            state={state}
            templates={templates}
            templatesPending={templatesPending}
            onChange={patch}
            errors={{
              name: errorText(errorsOf("config").name),
              template: errorText(errorsOf("config").template),
              fromName: errorText(errorsOf("config").fromName),
              replyTo: errorText(errorsOf("config").replyTo),
              schedule: errorText(errorsOf("config").schedule),
            }}
          />
        ) : null}
        {step === "contacts" ? (
          <CampaignAudiencePicker
            filter={state.filter}
            selection={state.selection}
            onChange={patch}
            error={errorText(errorsOf("contacts").contacts)}
          />
        ) : null}
        {step === "review" ? (
          <CampaignReviewStep state={state} template={template} onEdit={setIndex} />
        ) : null}
      </Stack>
    </AppModal>
  );
}

function ConfigStep({
  state,
  templates,
  templatesPending,
  onChange,
  errors,
}: {
  state: NewCampaignState;
  templates: EmailTemplate[];
  templatesPending: boolean;
  onChange: (next: Partial<NewCampaignState>) => void;
  errors: {
    name?: string;
    template?: string;
    fromName?: string;
    replyTo?: string;
    schedule?: string;
  };
}) {
  const { t } = useTranslation("emailMarketing");
  const { data: connection } = useEmailConnection();
  const picks = useMemo(() => quickSchedules(), []);
  return (
    <Stack gap="4">
      <FormField
        label={t("newCampaign.name")}
        placeholder={t("newCampaign.namePlaceholder")}
        value={state.name}
        onChange={(name) => onChange({ name })}
        error={errors.name}
        required
        data-cy="email-campaign-name"
      />
      <Stack gap="1.5">
        <Text fontSize="xs" color="text.secondary" fontWeight="500">
          {t("newCampaign.template")}
        </Text>
        <EmailTemplateSelect
          templates={templates}
          value={state.templateId}
          onChange={(templateId) => onChange({ templateId })}
          label={t("newCampaign.template")}
          error={errors.template}
          isLoading={templatesPending}
        />
        {errors.template ? (
          <FieldError fontSize="sm">
            {errors.template}
          </FieldError>
        ) : null}
      </Stack>
      <Stack gap="1.5">
        <SimpleGrid columns={{ base: 1, md: 2 }} gap="3.5">
          <FormField
            label={t("connection.fromName")}
            placeholder={connection?.fromName}
            value={state.fromName}
            onChange={(fromName) => onChange({ fromName })}
            error={errors.fromName}
            maxLength={120}
            data-cy="email-campaign-from-name"
          />
          <FormField
            label={t("connection.replyTo")}
            type="email"
            placeholder={connection?.replyTo ?? connection?.fromEmail}
            value={state.replyTo}
            onChange={(replyTo) => onChange({ replyTo })}
            error={errors.replyTo}
            maxLength={254}
            data-cy="email-campaign-reply-to"
          />
        </SimpleGrid>
        <Text fontSize="xs" color="text.muted">
          {t("newCampaign.senderHelper")}
        </Text>
      </Stack>
      <Stack gap="2">
        <Text fontSize="xs" color="text.secondary" fontWeight="500">
          {t("newCampaign.when")}
        </Text>
        <SegmentedControl<NewCampaignState["when"]>
          ariaLabel={t("newCampaign.when")}
          value={state.when}
          onChange={(when) => onChange({ when })}
          options={[
            { value: "now", label: t("newCampaign.whenNow"), icon: <FiSend /> },
            { value: "schedule", label: t("newCampaign.whenSchedule"), icon: <FiCalendar /> },
          ]}
        />
        {state.when === "schedule" ? (
          <Stack gap="3" pt="1">
            <Flex gap="2" wrap="wrap">
              {picks.map((pick) => {
                const isActive =
                  pick.value.date === state.schedule.date &&
                  pick.value.time === state.schedule.time;
                return (
                  <Button
                    key={pick.key}
                    h={FIELD_HEIGHT}
                    size="sm"
                    variant="outline"
                    borderColor={isActive ? "border.brand" : undefined}
                    bg={isActive ? "bg.muted" : undefined}
                    aria-pressed={isActive}
                    onClick={() => onChange({ schedule: pick.value })}
                    data-cy={`email-schedule-pick-${pick.key}`}
                  >
                    {t(`newCampaign.picks.${pick.key}`)}
                  </Button>
                );
              })}
            </Flex>
            <ScheduleFields
              value={state.schedule}
              onChange={(schedule) => onChange({ schedule })}
              error={errors.schedule}
              dataCy="email-schedule"
            />
          </Stack>
        ) : (
          <Text fontSize="xs" color="text.muted">
            {t("newCampaign.whenNowHelper")}
          </Text>
        )}
      </Stack>
    </Stack>
  );
}
