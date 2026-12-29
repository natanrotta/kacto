import { FieldError } from "@/design-system/forms/FieldError";

import { Box, chakra, Flex, Grid, Icon, Stack, Text } from "@chakra-ui/react";

import {
  PIPELINE_WEBHOOK_LIMITS,
  PIPELINE_WEBHOOK_MODES,
} from "@pingo/shared-types";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { TagDot, TagPicker } from "@/modules/contacts";
import type { PipelineWebhookMode } from "@/modules/pipeline/domain/entities/Pipeline";

import { webhookRowsOf } from "@/modules/pipeline/utils/pipelineWebhooks";
import { FormField } from "@/design-system/forms/FormField";
import {
  FiCheck,
  FiKanban,
  FiSparkles,
  FiUser,
  type IconType,
} from "@/design-system/foundations/icons";
import {
  PickerField,
  PickerOption,
} from "@/modules/pipeline/components/PickerField";

import { WebhookMapping } from "@/modules/pipeline/components/WebhookMapping";
import { GlyphTile } from "@/modules/pipeline/components/WebhookParts";
import { useWebhookFormController } from "@/modules/pipeline/hooks/useWebhookFormController";
import type { WebhookFormProps } from "@/modules/pipeline/hooks/useWebhookFormController";

const MODE_ICONS: Record<PipelineWebhookMode, IconType> = {
  CONTACT: FiUser,
  CONTACT_AND_DEAL: FiKanban,
};

/** A webhook to create or edit: its name, what it makes (a contact, or a
 *  contact and a deal in a stage), the JSON keys of each field, the tags,
 *  reusing a contact and the optional token. */
export function WebhookForm(props: WebhookFormProps) {
  const {
    formId,
    isEditing,
    groups,
    tags,
    templates,
    t,
    draft,
    setDraft,
    showErrors,
    openPicker,
    setOpenPicker,
    openStages,
    stage,
    isDeal,
    problems,
    set,
    submit,
    pipelineName,
    groupName,
    summary,
  } = useWebhookFormController(props);

  return (
    <chakra.form
      id={formId}
      onSubmit={submit}
      noValidate
      data-cy="pipeline-webhook-form"
    >
      <Stack gap="5">
        <Text fontSize="md" fontWeight="semibold" color="text.primary">
          {t(isEditing ? "webhooks.form.editTitle" : "webhooks.form.newTitle")}
        </Text>
        <FormField
          label={t("webhooks.form.name")}
          required
          value={draft.name}
          onChange={(value) => set("name", value)}
          placeholder={t("webhooks.form.namePlaceholder")}
          maxLength={PIPELINE_WEBHOOK_LIMITS.nameMax}
          error={showErrors && problems.name ? t(problems.name) : undefined}
          data-cy="pipeline-webhook-name"
        />

        <Stack gap="1.5">
          <Text
            id={`${formId}-mode`}
            fontSize="sm"
            fontWeight="medium"
            color="text.secondary"
          >
            {t("webhooks.form.mode")}
          </Text>
          <Grid
            role="radiogroup"
            aria-labelledby={`${formId}-mode`}
            templateColumns={{ base: "1fr", sm: "1fr 1fr" }}
            gap="3"
          >
            {PIPELINE_WEBHOOK_MODES.map((mode) => (
              <ModeCard
                key={mode}
                icon={MODE_ICONS[mode]}
                title={t(`webhooks.form.modes.${mode}.title`)}
                hint={t(`webhooks.form.modes.${mode}.hint`)}
                isSelected={draft.mode === mode}
                onSelect={() => set("mode", mode)}
                dataCy={`pipeline-webhook-mode-${mode}`}
              />
            ))}
          </Grid>
        </Stack>

        {isDeal ? (
          <Grid templateColumns={{ base: "1fr", sm: "1fr 1fr" }} gap="4">
            <PickerField
              label={t("webhooks.form.pipeline")}
              open={openPicker === "pipeline"}
              onOpenChange={(open) => setOpenPicker(open ? "pipeline" : null)}
              value={
                <>
                  <Icon boxSize="4" color="text.muted" aria-hidden>
                    <FiKanban />
                  </Icon>
                  <Text
                    fontSize="sm"
                    fontWeight="medium"
                    color="text.primary"
                    truncate
                  >
                    {groupName} › {pipelineName}
                  </Text>
                </>
              }
              data-cy="pipeline-webhook-pipeline"
            >
              <Stack
                role="listbox"
                aria-label={t("webhooks.form.pipeline")}
                gap="2"
                p="1.5"
                maxH="280px"
                overflowY="auto"
              >
                {groups.map((group) => (
                  <Stack key={group.id} gap="0.5">
                    <Text
                      fontSize="xs"
                      fontWeight="medium"
                      color="text.muted"
                      px="3"
                      pt="1.5"
                      truncate
                    >
                      {group.emoji} {group.name}
                    </Text>
                    {group.pipelines.map((pipeline) => (
                      <PickerOption
                        key={pipeline.id}
                        isSelected={pipeline.id === draft.pipelineId}
                        onSelect={() => {
                          set("pipelineId", pipeline.id);
                          setOpenPicker(null);
                        }}
                      >
                        <Text
                          flex="1"
                          fontSize="sm"
                          fontWeight="medium"
                          color="text.primary"
                          truncate
                        >
                          {pipeline.name}
                        </Text>
                        {pipeline.id === draft.pipelineId ? (
                          <FiCheck aria-hidden />
                        ) : null}
                      </PickerOption>
                    ))}
                  </Stack>
                ))}
              </Stack>
            </PickerField>
            <Stack gap="1">
              <PickerField
                label={t("webhooks.form.stage")}
                open={openPicker === "stage"}
                onOpenChange={(open) => setOpenPicker(open ? "stage" : null)}
                isInvalid={showErrors && Boolean(problems.stage)}
                value={
                  stage ? (
                    <>
                      <TagDot color={stage.color} />
                      <Text
                        fontSize="sm"
                        fontWeight="medium"
                        color="text.primary"
                        truncate
                      >
                        {stage.name}
                      </Text>
                    </>
                  ) : (
                    <Text fontSize="sm" color="text.muted">
                      {t("webhooks.form.stagePlaceholder")}
                    </Text>
                  )
                }
                data-cy="pipeline-webhook-stage"
              >
                <Stack
                  role="listbox"
                  aria-label={t("webhooks.form.stage")}
                  gap="0.5"
                  p="1.5"
                  maxH="280px"
                  overflowY="auto"
                >
                  {openStages.map((item) => (
                    <PickerOption
                      key={item.id}
                      isSelected={item.id === stage?.id}
                      onSelect={() => {
                        set("stageId", item.id);
                        setOpenPicker(null);
                      }}
                    >
                      <TagDot color={item.color} />
                      <Text
                        flex="1"
                        fontSize="sm"
                        fontWeight="medium"
                        color="text.primary"
                        truncate
                      >
                        {item.name}
                      </Text>
                      {item.id === stage?.id ? <FiCheck aria-hidden /> : null}
                    </PickerOption>
                  ))}
                </Stack>
              </PickerField>
              {showErrors && problems.stage ? (
                <FieldError>{t(problems.stage)}</FieldError>
              ) : null}
            </Stack>
          </Grid>
        ) : null}

        <WebhookMapping
          rows={webhookRowsOf(draft)}
          isDeal={isDeal}
          templates={templates}
          problems={showErrors ? problems : null}
          onChange={(update) =>
            setDraft((current) => ({ ...current, rows: update(current.rows) }))
          }
        />

        <TagPicker
          label={t("webhooks.form.contactTags")}
          placeholder={t("webhooks.form.contactTagsPlaceholder")}
          value={draft.contactTagIds}
          onChange={(ids) =>
            set("contactTagIds", ids.slice(0, PIPELINE_WEBHOOK_LIMITS.tagsMax))
          }
          known={tags}
          data-cy="pipeline-webhook-contact-tags"
        />
        {isDeal ? (
          <TagPicker
            label={t("webhooks.form.dealTags")}
            placeholder={t("webhooks.form.dealTagsPlaceholder")}
            value={draft.dealTagIds}
            onChange={(ids) =>
              set("dealTagIds", ids.slice(0, PIPELINE_WEBHOOK_LIMITS.tagsMax))
            }
            known={tags}
            data-cy="pipeline-webhook-deal-tags"
          />
        ) : null}

        <Stack gap="2">
          <SwitchRow
            variant="card"
            size="sm"
            label={t("webhooks.form.reuse")}
            hint={t("webhooks.form.reuseHint")}
            checked={draft.reuseContact}
            onChange={(checked) => set("reuseContact", checked)}
            dataCy="pipeline-webhook-reuse"
          />
          <SwitchRow
            variant="card"
            size="sm"
            label={t("webhooks.form.token")}
            hint={t("webhooks.form.tokenHint")}
            checked={draft.requireToken}
            onChange={(checked) => set("requireToken", checked)}
            dataCy="pipeline-webhook-token"
          />
        </Stack>

        <Flex
          align="flex-start"
          gap="2.5"
          p="3"
          borderRadius="lg"
          borderWidth="1px"
          borderColor="status.info.border"
          bg="status.info.bg"
          data-cy="pipeline-webhook-summary"
        >
          <Icon boxSize="3.5" mt="0.5" color="status.info.fg" aria-hidden>
            <FiSparkles />
          </Icon>
          <Text fontSize="xs" color="text.primary">
            {summary}
          </Text>
        </Flex>
      </Stack>
    </chakra.form>
  );
}

interface ModeCardProps {
  icon: IconType;
  title: string;
  hint: string;
  isSelected: boolean;
  onSelect: () => void;
  dataCy: string;
}

function ModeCard({
  icon,
  title,
  hint,
  isSelected,
  onSelect,
  dataCy,
}: ModeCardProps) {
  return (
    <chakra.button
      type="button"
      role="radio"
      aria-checked={isSelected}
      onClick={onSelect}
      display="flex"
      alignItems="center"
      gap="3"
      p="3"
      textAlign="start"
      borderRadius="xl"
      borderWidth="1px"
      borderColor={isSelected ? "border.brand" : "border.default"}
      bg={isSelected ? "brand.subtle" : "bg.surface"}
      boxShadow={isSelected ? "0 0 0 3px {colors.brand.muted}" : undefined}
      transition="border-color 0.15s, box-shadow 0.15s"
      _hover={{ borderColor: isSelected ? "border.brand" : "border.strong" }}
      _focusVisible={{
        outline: "2px solid",
        outlineColor: "border.focus",
        outlineOffset: "1px",
      }}
      data-cy={dataCy}
    >
      <GlyphTile icon={icon} isMuted={!isSelected} />
      <Stack gap="0" flex="1" minW={0}>
        <Text fontSize="sm" fontWeight="semibold" color="text.primary">
          {title}
        </Text>
        <Text fontSize="xs" color="text.muted">
          {hint}
        </Text>
      </Stack>
      <Box
        aria-hidden
        boxSize="4"
        flexShrink={0}
        borderRadius="full"
        borderWidth={isSelected ? "4.5px" : "1.5px"}
        borderColor={isSelected ? "border.brand" : "border.strong"}
        bg="bg.surface"
      />
    </chakra.button>
  );
}
