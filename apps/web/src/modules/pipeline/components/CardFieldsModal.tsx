import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { memo, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Grid,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { MAX_CARD_CUSTOM_FIELDS_PER_KIND } from "@kacto/shared-types";
import { useFeature } from "@/core/access/FeatureContext";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { CheckboxField } from "@/design-system/forms/CheckboxField";
import { SearchSelect } from "@/design-system/forms/SearchSelect";
import { Notice } from "@/design-system/feedback/Notice";
import {
  FiCheck,
  FiLayoutTemplate,
  FiRotateCcw,
} from "@/design-system/foundations/icons";
import { PageIconTile } from "@/design-system/layout/PageIconTile";
import {
  fieldKey,
  normalizeFieldSearch,
  type FilterChoice,
  type RecordKind,
} from "@/modules/custom-fields";
import { CardLayoutContext } from "../context/cardLayout";
import type { Pipeline } from "../domain/entities/Pipeline";
import { useCardFieldsController } from "../hooks/useCardFieldsController";
import { DealCardView } from "./DealCardView";

const sections = {
  deal: ["value", "assignee", "age", "createdAt", "dealTags"],
  contact: ["email", "phone", "contactLine", "contactTags"],
} as const;
const noop = () => undefined;

interface Props {
  pipeline: Pipeline;
  onClose: () => void;
  finalFocusEl: () => HTMLElement | null;
}

export function CardFieldsModal({ pipeline, onClose, finalFocusEl }: Props) {
  const {
    t,
    choices,
    query,
    layout,
    preview,
    now,
    toggle,
    dirty,
    submit,
    discard,
    setDiscard,
    saving,
    close,
    restore,
  } = useCardFieldsController(pipeline, onClose);
  const phase = useLoadingPhase(query.isPending);
  const contacts = useFeature("CONTACTS");
  return (
    <>
      <AppModal
        isOpen
        onClose={close}
        finalFocusEl={finalFocusEl}
        title={t("settings.cards")}
        titleIcon={<PageIconTile icon={FiLayoutTemplate} />}
        description={t("cards.description", { name: pipeline.name })}
        size="xl"
        maxW="min(820px, 94vw)"
        isBodyFill
        isBodyFlush
        height="min(650px, 92dvh)"
        primaryActionLabel={t("common:actions.save")}
        primaryActionIcon={<FiCheck aria-hidden />}
        isPrimaryDisabled={phase !== "ready" || !dirty || !query.isSuccess}
        isLocked={saving}
        isPrimaryLoading={saving}
        onPrimaryAction={submit}
      >
        <Grid
          flex="1"
          minH="0"
          templateColumns={{ base: "minmax(0,1fr)", md: "minmax(0,1fr) 348px" }}
          templateRows={{ base: "auto minmax(0,1fr)", md: "minmax(0,1fr)" }}
        >
          <Stack
            minW="0"
            gap="5"
            p="5"
            overflowY="auto"
            gridRow={{ base: "2", md: "1" }}
          >
            {(["deal", "contact"] as const).map((kind) => (
              <Stack
                key={kind}
                role="group"
                aria-label={t(`cards.${kind}`)}
                gap="3"
                minW="0"
              >
                <Text fontSize="sm" fontWeight="semibold">
                  {t(`cards.${kind}`)}
                </Text>
                <SimpleGrid columns={2} gap="3">
                  {sections[kind].map((key) => (
                    <CheckboxField
                      key={key}
                      label={t(`cards.${key}`)}
                      checked={layout.fields.includes(key)}
                      disabled={saving}
                      onChange={() => toggle(key)}
                    />
                  ))}
                </SimpleGrid>
                {(kind === "deal" || contacts) &&
                  (phase !== "ready" ? (
                    <DelayedSkeleton phase={phase}>
                      <Skeleton h="10" />
                    </DelayedSkeleton>
                  ) : query.isSuccess ? (
                    <CustomPicker
                      kind={kind}
                      fields={layout.fields}
                      choices={choices}
                      toggle={toggle}
                      disabled={saving}
                    />
                  ) : null)}
              </Stack>
            ))}
            {phase === "ready" && query.isError && (
              <Notice
                tone="error"
                action={
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void query.refetch()}
                  >
                    {t("error.retry")}
                  </Button>
                }
              >
                {t("cards.error")}
              </Notice>
            )}
            <Button
              alignSelf="start"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={restore}
            >
              <FiRotateCcw aria-hidden />
              {t("cards.reset")}
            </Button>
          </Stack>
          <Stack
            gridRow="1"
            gridColumn={{ base: "1", md: "2" }}
            bg="bg.subtle"
            p={{ base: "3", md: "5" }}
            gap="3"
            overflowY="auto"
            maxH={{ base: "min(29dvh, 248px)", md: "none" }}
            minW="0"
            borderInlineStartWidth={{ base: "0", md: "1px" }}
            borderColor="border.subtle"
          >
            <Text fontSize="sm" fontWeight="semibold">
              {t("cards.preview")}
            </Text>
            <Box
              aria-live="polite"
              pointerEvents="none"
              w="full"
              maxW="300px"
              mx="auto"
            >
              <CardLayoutContext.Provider value={layout.fields}>
                <DealCardView
                  preview
                  deal={preview}
                  now={now}
                  onOpen={noop}
                  onSelect={noop}
                  onClose={noop}
                  onRemove={noop}
                />
              </CardLayoutContext.Provider>
            </Box>
            <Text hideBelow="md" fontSize="xs" color="text.muted">
              {t("cards.hint")}
            </Text>
          </Stack>
        </Grid>
      </AppModal>
      <ConfirmDialog
        isOpen={discard}
        onClose={() => setDiscard(false)}
        onConfirm={onClose}
        title={t("stages.discardTitle")}
        description={t("cards.discard")}
        confirmLabel={t("stages.discardConfirm")}
      />
    </>
  );
}

const CustomPicker = memo(function CustomPicker({
  kind,
  choices,
  fields,
  toggle,
  disabled,
}: {
  kind: RecordKind;
  choices: FilterChoice[];
  fields: readonly string[];
  toggle: (key: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation("pipeline");
  const { t: tf } = useTranslation("customFields");
  const [search, setSearch] = useState("");
  const term = normalizeFieldSearch(search);
  const available = choices.filter(
    (item) => item.kind === kind && typeof item.field !== "string",
  );
  const selected = available.filter((item) => fields.includes(fieldKey(item)));
  const full = selected.length >= MAX_CARD_CUSTOM_FIELDS_PER_KIND;
  const items = (full ? selected : available).filter((item) =>
    item.search.includes(term),
  );
  return (
    <SearchSelect<FilterChoice>
      isMultiple
      isDisabled={disabled || !available.length}
      label={t(`cards.custom.${kind}`)}
      placeholder={available.length ? tf("filter.pick") : tf("filter.noFields")}
      searchPlaceholder={tf("filter.search")}
      emptyText={tf("filter.noFields")}
      search={search}
      onSearchChange={setSearch}
      items={items}
      groupBy={(item) => item.group}
      getKey={fieldKey}
      listHeader={
        full ? (
          <Text p="2" textStyle="caption">
            {t("cards.limit", { count: MAX_CARD_CUSTOM_FIELDS_PER_KIND })}
          </Text>
        ) : undefined
      }
      renderItem={(item) => (
        <Text fontSize="sm" title={item.label} truncate>
          {item.label}
        </Text>
      )}
      isSelected={(item) => fields.includes(fieldKey(item))}
      onSelect={(item) => toggle(fieldKey(item))}
      value={
        selected.length ? (
          <Flex minW={0} gap="1" wrap="wrap">
            {selected.map((item) => (
              <Text
                key={fieldKey(item)}
                bg="bg.muted"
                px="1.5"
                borderRadius="md"
                fontSize="xs"
                truncate
                title={item.group + " · " + item.label}
              >
                {item.label}
              </Text>
            ))}
          </Flex>
        ) : null
      }
    />
  );
});
