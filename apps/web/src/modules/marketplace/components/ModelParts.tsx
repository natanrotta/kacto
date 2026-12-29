import { Flex, Stack, Text } from "@chakra-ui/react";
import { EMAIL_TEMPLATE_LIMITS } from "@kacto/shared-types";

import { FormField } from "@/design-system/forms/FormField";
import { FiCheckCircle } from "@/design-system/foundations/icons";

import { Notice } from "@/design-system/feedback/Notice";
import { AgentModelFields } from "@/modules/marketplace/components/AgentModelFields";
import { AgentNextSteps } from "@/modules/marketplace/components/AgentNextSteps";
import { AgentPairs } from "@/modules/marketplace/components/AgentPairs";
import { AgentPartBody } from "@/modules/marketplace/components/AgentPartBody";
import { AgentRoomNotice } from "@/modules/marketplace/components/AgentRoomNotice";
import { EmailPartBody } from "@/modules/marketplace/components/EmailPartBody";
import { FieldList } from "@/modules/marketplace/components/FieldList";
import { FieldModelFields } from "@/modules/marketplace/components/FieldModelFields";
import { FieldRoomNotice } from "@/modules/marketplace/components/FieldRoomNotice";
import { PartList } from "@/modules/marketplace/components/PartList";
import { PartState } from "@/modules/marketplace/components/PartState";
import { PipelineFields } from "@/modules/marketplace/components/PipelineFields";
import { PipelineGroupField } from "@/modules/marketplace/components/PipelineGroupField";
import { StageStrip } from "@/modules/marketplace/components/StageStrip";
import { useModelPartsController } from "@/modules/marketplace/hooks/useModelPartsController";
import type { ModelPartsProps } from "@/modules/marketplace/hooks/useModelPartsController";

/** Every piece of a model: first what the model itself is, with its name, and
 *  then what it has inside. */
export function ModelParts(props: ModelPartsProps) {
  const {
    model,
    parts,
    own,
    fieldRoom,
    agentRoom,
    isApplied,
    isPending,
    choices,
    nameRef,
    hasTakenName,
    onNameChange,
    showsErrors,
    t,
    topRef,
    content,
    inside,
    sensitive,
    agents,
    hasGroup,
    nameField,
  } = useModelPartsController(props);

  return (
    <Stack ref={content} gap="5" inert={isPending}>
      <Text
        ref={topRef}
        scrollMarginTop="5"
        display="flex"
        alignItems="center"
        gap="2"
        fontWeight="semibold"
        fontSize="xl"
        color={isApplied ? "status.success.fg" : "text.primary"}
        role={isApplied ? "status" : undefined}
      >
        {isApplied && (
          <Flex
            as="span"
            align="center"
            justify="center"
            bg="status.success.bg"
            borderRadius="full"
            boxSize="8"
            flexShrink="0"
            aria-hidden
          >
            <FiCheckCircle />
          </Flex>
        )}
        {t(
          isApplied
            ? parts.some(({ isNew }) => isNew)
              ? "modal.applied"
              : "modal.nothingNew"
            : "modal.choose",
        )}
      </Text>
      {own && (isApplied || !own.isNew) ? (
        <Flex align="center" justify="space-between" gap="3">
          <Text textStyle="label" color="text.primary">
            {own.label}
          </Text>
          <PartState part={own} isApplied={isApplied} />
        </Flex>
      ) : null}
      {isApplied && agents.length > 0 ? (
        <AgentNextSteps agents={agents} />
      ) : null}
      {own?.isNew && own.type === "pipeline" ? (
        <Stack as="section" gap="4">
          {isApplied ? null : (
            <PipelineFields
              {...nameField}
              nameError={hasTakenName ? t("pipeline.nameTaken") : undefined}
              groupId={choices.groupId}
              onGroupChange={choices.setGroupId}
            />
          )}
          <StageStrip stages={own.stages} />
          {model?.area === "service" ? (
            <Text fontSize="xs" color="text.muted">
              {t("pipeline.serviceHint")}
            </Text>
          ) : null}
        </Stack>
      ) : null}
      {own?.isNew && own.type === "fieldTemplate" ? (
        <Stack as="section" gap="4">
          {isApplied ? null : (
            <FieldModelFields
              {...nameField}
              nameError={hasTakenName ? t("fields.nameTaken") : undefined}
              record={own.record}
              room={choices.linkRoom}
              isAutoLinked={choices.isAutoLinked}
              onAutoLinkChange={choices.setAutoLinked}
            />
          )}
          {own.isSensitive ? (
            <Notice tone="info">{t("fields.sensitive")}</Notice>
          ) : null}
          <FieldList fields={own.fields} />
        </Stack>
      ) : null}
      {own?.isNew && own.type === "email" ? (
        <Stack as="section" gap="4">
          {isApplied ? null : (
            <FormField
              ref={nameRef}
              label={t("emails.name")}
              error={hasTakenName ? t("emails.nameTaken") : undefined}
              value={choices.name}
              onChange={onNameChange}
              maxLength={EMAIL_TEMPLATE_LIMITS.name}
              autoComplete="off"
            />
          )}
          <EmailPartBody part={own} />
        </Stack>
      ) : null}
      {own?.isNew && own.type === "agent" ? (
        <Stack as="section" gap="4">
          {isApplied ? null : (
            <AgentModelFields
              {...nameField}
              part={own}
              nameError={hasTakenName ? t("agents.nameTaken") : undefined}
              choices={choices}
              showsErrors={showsErrors}
            />
          )}
          <AgentPartBody part={own} />
          <AgentPairs pairs={own.pairs} />
        </Stack>
      ) : null}
      {hasGroup ? (
        <PipelineGroupField
          value={choices.groupId}
          onChange={choices.setGroupId}
        />
      ) : null}
      {!isApplied && agentRoom !== undefined && choices.isOverAgentRoom ? (
        <AgentRoomNotice room={agentRoom} isKit={own?.type !== "agent"} />
      ) : null}
      {!isApplied &&
      fieldRoom &&
      parts.some((part) => part.type === "fieldTemplate" && part.isNew) ? (
        <FieldRoomNotice
          room={fieldRoom.account}
          isOver={choices.isOverRoom}
          isKit={own?.type !== "fieldTemplate"}
        />
      ) : null}
      {sensitive.length > 0 ? (
        <Notice tone="info">
          {t("fields.sensitiveInside", {
            count: sensitive.length,
            names: sensitive.map(({ label }) => label).join(", "),
          })}
        </Notice>
      ) : null}
      <PartList
        key={isApplied ? "result" : "choices"}
        parts={inside}
        isIn={choices.isIn}
        onToggle={choices.toggle}
        isApplied={isApplied}
      />
      {inside.some(
        (part) =>
          part.type === "fieldTemplate" && part.isNew && !part.isBlocked,
      ) ? (
        <Text fontSize="xs" color="text.muted">
          {t("fields.kitHint")}
        </Text>
      ) : null}
      {parts.some(
        (part) => part.type === "email" && part.isNew && !part.isBlocked,
      ) ? (
        <Stack gap="1" fontSize="xs" color="text.muted">
          <Text>{t("emails.hint")}</Text>
          {parts.some(
            (part) => part.type === "email" && part.day !== undefined,
          ) ? (
            <Text>{t("emails.seriesHint")}</Text>
          ) : null}
        </Stack>
      ) : null}
      {!isApplied && parts.some(({ isNew }) => !isNew) ? (
        <Text fontSize="xs" color="text.muted">
          {t("modal.reuseHint")}
        </Text>
      ) : null}
    </Stack>
  );
}
