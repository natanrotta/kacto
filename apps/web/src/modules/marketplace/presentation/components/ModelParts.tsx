import type { RefObject } from "react";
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
import { Notice } from "@/shared/components/ui/Notice";
import { EmailPartBody } from "./EmailPartBody";
import { FieldList } from "./FieldList";
import { FieldModelFields } from "./FieldModelFields";
import { FieldRoomNotice } from "./FieldRoomNotice";
import { PartList } from "./PartList";
import { PartState } from "./PartState";
import { PipelineFields } from "./PipelineFields";
import { StageStrip } from "./StageStrip";

interface ModelPartsProps {
  model: MarketplaceModelDetail["model"] | undefined;
  /** What applying it would do or, once applied, what it did. */
  parts: MarketplacePart[];
  own: MarketplacePart | undefined;
  fieldRoom: MarketplaceFieldRoom | undefined;
  isApplied: boolean;
  isPending: boolean;
  choices: ModelChoices;
  nameRef: RefObject<HTMLInputElement | null>;
  hasTakenName: boolean;
  onNameChange: (name: string) => void;
}

/** Every piece of a model: first what the model itself is, with its name, and
 *  then what it has inside. */
export function ModelParts({
  model,
  parts,
  own,
  fieldRoom,
  isApplied,
  isPending,
  choices,
  nameRef,
  hasTakenName,
  onNameChange,
}: ModelPartsProps) {
  const { t } = useTranslation("marketplace");
  const inside = parts.filter((part) => part !== own);
  const sensitive = inside.filter(
    (part) =>
      part.type === "fieldTemplate" &&
      part.isSensitive &&
      part.isNew &&
      (isApplied || choices.isIn(part)),
  );
  const nameField = { nameRef, name: choices.name, onNameChange };
  return (
    <Stack gap="5" inert={isPending}>
      <Text fontSize="sm" color="text.secondary">
        {t(isApplied ? "modal.applied" : "modal.choose")}
      </Text>
      {own && isApplied ? (
        <Flex align="center" justify="space-between" gap="3">
          <Text textStyle="label" color="text.primary">
            {own.label}
          </Text>
          <PartState part={own} isApplied />
        </Flex>
      ) : null}
      {own?.type === "pipeline" ? (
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
      {own?.type === "fieldTemplate" ? (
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
      {own?.type === "email" ? (
        <Stack as="section" gap="4">
          {isApplied ? null : (
            <FormField
              ref={nameRef}
              label={t("emails.name")}
              value={choices.name}
              onChange={onNameChange}
              maxLength={EMAIL_TEMPLATE_LIMITS.name}
              autoComplete="off"
            />
          )}
          <EmailPartBody part={own} />
        </Stack>
      ) : null}
      {!isApplied && fieldRoom ? (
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
        parts={inside}
        isIn={choices.isIn}
        onToggle={choices.toggle}
        isApplied={isApplied}
      />
      {inside.some(
        (part) => part.type === "fieldTemplate" && !part.isBlocked,
      ) ? (
        <Text fontSize="xs" color="text.muted">
          {t("fields.kitHint")}
        </Text>
      ) : null}
      {parts.some((part) => part.type === "email" && !part.isBlocked) ? (
        <Stack gap="1" fontSize="xs" color="text.muted">
          <Text>{t("emails.hint")}</Text>
          {own?.type === "email" ? null : <Text>{t("emails.seriesHint")}</Text>}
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
