import { FieldError } from "@/design-system/forms/FieldError";
import { FIELD_HEIGHT } from "@pingo/theme";

import { Button, Flex, SimpleGrid, Stack, Text } from "@chakra-ui/react";

import type { EmailTemplate } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { CampaignReviewStep } from "@/modules/email-marketing/components/CampaignReviewStep";
import { CampaignAudiencePicker } from "@/modules/email-marketing/components/CampaignAudiencePicker";
import { EmailTemplateSelect } from "@/modules/email-marketing/components/EmailTemplateSelect";
import { ScheduleFields } from "@/design-system/forms/ScheduleFields";

import { type NewCampaignState } from "@/modules/email-marketing/utils/newCampaign";
import { FormField } from "@/design-system/forms/FormField";
import { FiCalendar, FiSend } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { Stepper } from "@/design-system/navigation/Stepper";
import { useEmailCampaignCreateModalController } from "@/modules/email-marketing/hooks/useEmailCampaignCreateModalController";
import type { EmailCampaignCreateModalProps } from "@/modules/email-marketing/hooks/useEmailCampaignCreateModalController";
import { useConfigStepController } from "@/modules/email-marketing/hooks/useConfigStepController";

/**
 * A new campaign in three steps: its name, template and when it goes out;
 * who gets it; and a summary with the e-mail as it is sent. A draft can be
 * saved from any step once it has a name, a template and a contact.
 * Rendered only while open, so each opening starts blank.
 */
export function EmailCampaignCreateModal(props: EmailCampaignCreateModalProps) {
  const {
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
  } = useEmailCampaignCreateModalController(props);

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
      isPrimaryLoading={
        create.isPending && create.variables?.action !== "draft"
      }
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
          <CampaignReviewStep
            state={state}
            template={template}
            onEdit={setIndex}
          />
        ) : null}
      </Stack>
    </AppModal>
  );
}

function ConfigStep(props: {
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
  const {
    state,
    templates,
    templatesPending,
    onChange,
    errors,
    t,
    connection,
    picks,
  } = useConfigStepController(props);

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
          <FieldError fontSize="sm">{errors.template}</FieldError>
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
            {
              value: "schedule",
              label: t("newCampaign.whenSchedule"),
              icon: <FiCalendar />,
            },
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
