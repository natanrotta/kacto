import { type RefObject, useEffect, useRef } from "react";
import { Flex, Stack, Text } from "@chakra-ui/react";
import { EMAIL_TEMPLATE_LIMITS } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import type {
  MarketplaceFieldRoom,
  MarketplaceModelDetail,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import type { ModelChoices } from "@/modules/marketplace/presentation/hooks/useModelChoices";
import { FormField } from "@/shared/components/forms/FormField";
import { FiCheckCircle } from "@/shared/components/icons";
import { useEnterOnMount, useEnterOnChange } from "@/shared/lib/motion";
import { Notice } from "@/shared/components/ui/Notice";
import { AgentModelFields } from "./AgentModelFields";
import { AgentNextSteps } from "./AgentNextSteps";
import { AgentPairs } from "./AgentPairs";
import { AgentPartBody } from "./AgentPartBody";
import { AgentRoomNotice } from "./AgentRoomNotice";
import { EmailPartBody } from "./EmailPartBody";
import { FieldList } from "./FieldList";
import { FieldModelFields } from "./FieldModelFields";
import { FieldRoomNotice } from "./FieldRoomNotice";
import { PartList } from "./PartList";
import { PartState } from "./PartState";
import { PipelineFields } from "./PipelineFields";
import { PipelineGroupField } from "./PipelineGroupField";
import { StageStrip } from "./StageStrip";

interface ModelPartsProps {
  model: MarketplaceModelDetail["model"] | undefined;
  /** What applying it would do or, once applied, what it did. */
  parts: MarketplacePart[];
  own: MarketplacePart | undefined;
  fieldRoom: MarketplaceFieldRoom | undefined;
  agentRoom: number | undefined;
  isApplied: boolean;
  isPending: boolean;
  choices: ModelChoices;
  nameRef: RefObject<HTMLInputElement | null>;
  hasTakenName: boolean;
  onNameChange: (name: string) => void;
  /** The user tried to apply it with something missing. */
  showsErrors: boolean;
}

/** Every piece of a model: first what the model itself is, with its name, and
 *  then what it has inside. */
export function ModelParts({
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
}: ModelPartsProps) {
  const { t } = useTranslation("marketplace");
  const topRef = useRef<HTMLParagraphElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useEnterOnMount(content, { y: 8, durationMs: 240 });
  useEnterOnChange(content, isApplied);
  // The previous step may have been scrolled to the end of a long list.
  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "start" });
  }, [isApplied]);
  const inside = parts.filter((part) => part !== own);
  const sensitive = inside.filter(
    (part) =>
      part.type === "fieldTemplate" &&
      part.isSensitive &&
      part.isNew &&
      (isApplied || choices.isIn(part)),
  );
  const agents = parts
    .filter((part) => part.type === "agent")
    .filter((part) => part.isNew);
  const hasGroup =
    !isApplied && own?.type !== "pipeline" && choices.hasPipeline;
  const nameField = { nameRef, name: choices.name, onNameChange };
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
