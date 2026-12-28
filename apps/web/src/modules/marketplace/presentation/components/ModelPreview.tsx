import { useEffect, useRef, useState } from "react";
import { Flex, Grid, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { TagChip } from "@/modules/contacts";
import type {
  MarketplaceModel,
  MarketplaceModelDetail,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import type { ModelChoices } from "@/modules/marketplace/presentation/hooks/useModelChoices";
import { FiCheckCircle } from "@/shared/components/icons";
import { SelectField } from "@/shared/components/forms/SelectField";
import { Notice } from "@/shared/components/ui/Notice";
import { PageTabs } from "@/shared/components/ui/PageTabs";
import { useEnterOnMount } from "@/shared/lib/motion";
import { formatShortDate } from "@/shared/utils/date";
import { AgentPairs } from "./AgentPairs";
import { AgentPartBody } from "./AgentPartBody";
import { EmailPartBody } from "./EmailPartBody";
import { FieldList } from "./FieldList";
import { InstallationDetails } from "./InstallationDetails";
import { PartState } from "./PartState";
import { StageStrip } from "./StageStrip";

interface ModelPreviewProps {
  detail: MarketplaceModelDetail;
  lastApplied?: MarketplaceModel["lastApplied"];
  selection?: {
    choices: ModelChoices;
    group?: string;
  };
}

/** From the catalog, show the whole plan. From setup, preview just the
 * current selection, including the name and destination chosen there. */
export function ModelPreview({
  detail: { model, parts: plan, lastInstallation },
  lastApplied,
  selection,
}: ModelPreviewProps) {
  const { t } = useTranslation("marketplace");
  const top = useRef<HTMLDivElement>(null);
  useEnterOnMount(top, { y: 8, durationMs: 240 });
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, []);
  const choices = selection?.choices;
  const parts = choices
    ? plan
        .filter(choices.isIn)
        .map((part) =>
          part === choices.own ? { ...part, label: choices.name.trim() } : part,
        )
    : plan;
  const groups = [...new Set(parts.map(({ type }) => type))].map((type) => {
    const items = parts.filter((part) => part.type === type);
    return {
      value: type,
      label: t(`sections.${type}`),
      count: items.length,
      parts: items,
    };
  });
  const [section, setSection] = useState<string>();
  const current = groups.find(({ value }) => value === section) ?? groups[0];
  const contents = current && (
    <Stack gap="4" pt={groups.length > 1 ? "5" : "0"}>
      {current.parts.some(({ isBlocked }) => isBlocked) && (
        <Notice tone="info">{t(`blocked.${current.value}`)}</Notice>
      )}
      {current.value === "tag" || current.value === "lostReason" ? (
        <Grid
          as="ul"
          listStyleType="none"
          gap="2.5"
          templateColumns="repeat(auto-fit, minmax(min(100%, 255px), 1fr))"
        >
          {current.parts.map((part) => (
            <Flex
              as="li"
              key={part.key}
              align="center"
              justify="space-between"
              gap="2"
              py="3"
              px="3.5"
              borderWidth="1px"
              borderColor="border.subtle"
              borderRadius="lg"
              minW="0"
            >
              {part.type === "tag" ? (
                <TagChip label={part.label} color={part.color} />
              ) : (
                <Text fontSize="md">{part.label}</Text>
              )}
              {!part.isBlocked && <PartState part={part} isApplied={false} />}
            </Flex>
          ))}
        </Grid>
      ) : (
        <PreviewItem
          key={current.value}
          items={current.parts}
          parts={parts}
          model={model}
        />
      )}
    </Stack>
  );

  return (
    <Stack
      ref={top}
      gap="5"
      data-cy="marketplace-preview"
      minW="0"
      scrollMarginTop="5"
    >
      {selection ? (
        <Flex
          align="center"
          wrap="wrap"
          gap="3"
          bg="bg.brand.subtle"
          px="4"
          py="3"
          borderRadius="lg"
          fontSize="sm"
        >
          <Text fontWeight="semibold" color="text.brand">
            {t("modal.selected", { count: parts.length })}
          </Text>
          {selection.group && (
            <Text>
              {t("pipeline.group")} · {selection.group}
            </Text>
          )}
          {choices?.isAutoLinked && choices.own?.type === "fieldTemplate" && (
            <Text>{t(`fields.autoLink.${choices.own.record}`)}</Text>
          )}
        </Flex>
      ) : (
        <Text fontSize="md" lineHeight="1.6" color="text.secondary">
          {model.description}
        </Text>
      )}
      {lastInstallation && (
        <Flex align="center" gap="2" fontSize="sm" color="status.success.fg">
          <FiCheckCircle aria-hidden />
          {t(lastApplied?.by ? "card.appliedBy" : "card.applied", {
            date: formatShortDate(lastInstallation.appliedAt),
            name: lastApplied?.by,
          })}
        </Flex>
      )}
      {lastInstallation ? (
        <InstallationDetails {...lastInstallation} />
      ) : current && groups.length > 1 ? (
        <PageTabs
          items={groups}
          ariaLabel={t("modal.included")}
          value={current.value}
          onChange={setSection}
          px="0"
        >
          {contents}
        </PageTabs>
      ) : (
        contents
      )}
    </Stack>
  );
}

function PreviewItem({
  items,
  parts,
  model,
}: {
  items: MarketplacePart[];
  parts: MarketplacePart[];
  model: MarketplaceModelDetail["model"];
}) {
  const { t } = useTranslation("marketplace");
  const [selected, setSelected] = useState<string>();
  const item = items.find(({ key }) => key === selected) ?? items[0];
  if (!item) return null;
  return (
    <>
      {items.length === 1 && item.label && item.label !== model.name && (
        <Text fontSize="md" fontWeight="semibold" overflowWrap="anywhere">
          {item.label}
        </Text>
      )}
      {items.length > 1 && (
        <SelectField
          aria-label={t(`sections.${item.type}`)}
          value={item.key}
          onChange={setSelected}
          options={items.map((part) => ({
            value: part.key,
            label:
              part.type === "email" && part.day !== undefined
                ? `${t(part.day === 0 ? "emails.start" : "emails.day", { day: part.day })} · ${part.label}`
                : part.label,
          }))}
        />
      )}
      {item.isNew && item.type === "pipeline" && (
        <StageStrip stages={item.stages} />
      )}
      {item.type === "fieldTemplate" && (
        <>
          <Flex align="center" justify="space-between" gap="3">
            <Text fontWeight="semibold" fontSize="md">
              {t(`records.${item.record}`)}
            </Text>
            {!item.isBlocked && <PartState part={item} isApplied={false} />}
          </Flex>
          {item.description !== model.description && (
            <Text fontSize="sm" color="text.secondary">
              {item.description}
            </Text>
          )}
          {item.isArchived && <Notice>{t("fields.archived")}</Notice>}
          {item.isSensitive && (
            <Notice tone="info">{t("fields.sensitive")}</Notice>
          )}
          {item.isNew ? (
            <FieldList fields={item.fields} />
          ) : (
            <Notice tone="info">{t("modal.reuseHint")}</Notice>
          )}
        </>
      )}
      {item.isNew && item.type === "email" && (
        <>
          <EmailPartBody part={item} />
          <Text color="text.muted" fontSize="sm">
            {t("emails.hint")}{" "}
            {item.day !== undefined && t("emails.seriesHint")}
          </Text>
        </>
      )}
      {item.isNew && item.type === "agent" && (
        <>
          {item.description !== model.description && (
            <Text fontSize="md">{item.description}</Text>
          )}
          <AgentPartBody
            key={item.key}
            part={item}
            followed={parts
              .filter(({ key }) => item.follows?.includes(key))
              .map(({ label }) => label)}
          />
          <AgentPairs pairs={item.pairs} />
        </>
      )}
      {!item.isBlocked && !item.isNew && item.type !== "fieldTemplate" && (
        <>
          <PartState part={item} isApplied={false} />
          <Notice tone="info">{t("modal.reuseHint")}</Notice>
        </>
      )}
    </>
  );
}
