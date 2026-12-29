import { Box, chakra, Flex, Grid, Icon, Stack, Text } from "@chakra-ui/react";
import { Switch } from "@/design-system/primitives/switch";
import { TagDot } from "@/modules/contacts";
import {
  FiArrowRight,
  FiChevronLeft,
  FiKanban,
  FiUser,
  FiWebhook,
} from "@/design-system/foundations/icons";
import { DOTTED_GROUND } from "@/modules/pipeline/utils/webhookDisplay";
import { targetKey, targetOf } from "@/modules/pipeline/utils/webhookFields";
import { CopyButton } from "@/design-system/actions/CopyButton";
import { CopyField } from "@/design-system/forms/CopyField";
import { ReceivedLine } from "@/modules/pipeline/components/WebhookList";
import { WebhookFieldLabel } from "@/modules/pipeline/components/WebhookFieldLabel";
import { WebhookTagChips } from "@/modules/pipeline/components/WebhookParts";
import { WebhookAssigneeField } from "@/modules/pipeline/components/WebhookAssigneeField";
import { WebhookTestPanel } from "@/modules/pipeline/components/WebhookTestPanel";
import { useWebhookDetailController } from "@/modules/pipeline/hooks/useWebhookDetailController";
import type { WebhookDetailProps } from "@/modules/pipeline/hooks/useWebhookDetailController";
import {
  StepCard,
  StepArrow,
  HeaderCell,
  BodyCell,
  LabeledField,
} from "./WebhookDetailFields";

/** One webhook: what it receives, the contact and the deal it makes, its
 *  mapping, its URL (and token) and a request to copy. */
export function WebhookDetail(props: WebhookDetailProps) {
  const {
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
  } = useWebhookDetailController(props);

  const noTags = (
    <Text fontSize="xs" color="text.muted">
      {t("webhooks.detail.noTags")}
    </Text>
  );

  return (
    // Holds what is only for a screen reader: placed past the body, it would let
    // the dialog itself scroll.
    <Stack gap="5" position="relative" data-cy="pipeline-webhook-detail">
      <chakra.button
        type="button"
        onClick={onBack}
        alignSelf="flex-start"
        display="inline-flex"
        alignItems="center"
        gap="1"
        fontSize="xs"
        color="text.muted"
        borderRadius="sm"
        _hover={{ color: "text.primary" }}
        _focusVisible={{ outline: "2px solid", outlineColor: "border.focus" }}
        data-cy="pipeline-webhook-back"
      >
        <Icon boxSize="3.5" aria-hidden>
          <FiChevronLeft />
        </Icon>
        {t("webhooks.back")}
      </chakra.button>

      <Flex align="center" gap="3">
        <Stack gap="0.5" flex="1" minW={0}>
          <Text
            fontSize="md"
            fontWeight="semibold"
            color="text.primary"
            truncate
          >
            {webhook.name}
          </Text>
          <Text fontSize="xs" color="text.muted">
            <ReceivedLine webhook={webhook} now={now} locale={i18n.language} />
          </Text>
        </Stack>
        <Switch
          size="sm"
          checked={webhook.isActive}
          onCheckedChange={({ checked }) => onToggle(webhook, checked)}
          inputProps={{
            "aria-label": t("webhooks.toggle", { name: webhook.name }),
          }}
          data-cy="pipeline-webhook-detail-active"
        >
          <Text as="span" fontSize="xs" color="text.secondary">
            {t(
              webhook.isActive
                ? "webhooks.status.active"
                : "webhooks.status.paused",
            )}
          </Text>
        </Switch>
      </Flex>

      {testResult ? (
        <WebhookTestPanel
          result={testResult}
          templates={templates}
          onDismiss={onDismissTest}
        />
      ) : null}

      <Grid
        templateColumns={{
          base: "1fr",
          sm: isDeal ? "1fr auto 1fr auto 1fr" : "1fr auto 1fr",
        }}
        alignItems="stretch"
        gap="2"
        p="2.5"
        borderRadius="xl"
        borderWidth="1px"
        borderColor="border.subtle"
        {...DOTTED_GROUND}
      >
        <StepCard icon={FiWebhook} label={t("webhooks.detail.receives")}>
          <Text fontSize="sm" fontWeight="semibold" color="text.primary">
            {t("webhooks.detail.post")}
          </Text>
          <Text fontSize="xs" color="text.muted">
            {t("webhooks.detail.mapped", { count: webhook.fields.length })}
          </Text>
        </StepCard>
        <StepArrow />
        <StepCard icon={FiUser} label={t("webhooks.detail.contact")}>
          <Text fontSize="sm" fontWeight="semibold" color="text.primary">
            {t(
              webhook.reuseContact
                ? "webhooks.detail.reuse"
                : "webhooks.detail.always",
            )}
          </Text>
          <WebhookTagChips
            tagIds={webhook.contactTagIds}
            tags={tags}
            empty={noTags}
          />
        </StepCard>
        {isDeal ? (
          <>
            <StepArrow />
            <StepCard icon={FiKanban} label={t("webhooks.detail.deal")}>
              <Flex align="center" gap="1.5" minW={0}>
                {stage ? <TagDot color={stage.color} /> : null}
                <Text
                  fontSize="sm"
                  fontWeight="semibold"
                  color="text.primary"
                  truncate
                >
                  {stage?.name}
                </Text>
              </Flex>
              <Text fontSize="xs" color="text.muted" truncate>
                {detail.group.name} › {detail.pipeline.name}
              </Text>
              <WebhookTagChips
                tagIds={webhook.dealTagIds}
                tags={tags}
                empty={noTags}
              />
            </StepCard>
          </>
        ) : null}
      </Grid>

      <WebhookAssigneeField webhook={webhook} canChoose={canAssign} />

      <Stack gap="2">
        <Flex align="baseline" gap="2" wrap="wrap">
          <Text fontSize="sm" fontWeight="semibold" color="text.primary">
            {t("webhooks.detail.mapping")}
          </Text>
          <Text fontSize="xs" color="text.muted">
            {t("webhooks.detail.mappingHint")}
          </Text>
        </Flex>
        <Box
          as="table"
          w="full"
          borderRadius="lg"
          borderWidth="1px"
          borderColor="border.subtle"
          overflow="hidden"
          css={{ borderCollapse: "separate", borderSpacing: 0 }}
          data-cy="pipeline-webhook-mapping"
        >
          <thead>
            <Box as="tr" bg="bg.subtle">
              <HeaderCell>{t("webhooks.detail.jsonField")}</HeaderCell>
              <HeaderCell aria-hidden />
              <HeaderCell>{t("webhooks.detail.kactoField")}</HeaderCell>
            </Box>
          </thead>
          <tbody>
            {webhook.fields.map((line) => (
              <tr key={targetKey(targetOf(line))}>
                <BodyCell>
                  <Box
                    as="code"
                    display="inline-block"
                    px="1.5"
                    py="0.5"
                    borderRadius="sm"
                    borderWidth="1px"
                    borderColor="border.subtle"
                    bg="bg.subtle"
                    textStyle="mono"
                    fontSize="xs"
                    color="text.primary"
                    wordBreak="break-all"
                  >
                    {line.key}
                  </Box>
                </BodyCell>
                <BodyCell w="8">
                  <Icon boxSize="3.5" color="text.muted" aria-hidden>
                    <FiArrowRight />
                  </Icon>
                </BodyCell>
                <BodyCell>
                  <WebhookFieldLabel
                    target={targetOf(line)}
                    templates={templates}
                  />
                </BodyCell>
              </tr>
            ))}
          </tbody>
        </Box>
        <Text fontSize="xs" color="text.muted">
          {t("webhooks.detail.ignored")}
        </Text>
      </Stack>

      <LabeledField label={t("webhooks.detail.url")}>
        <CopyField value={url} copyLabel={t("webhooks.detail.copyUrl")} />
      </LabeledField>
      {webhook.token ? (
        <LabeledField label={t("webhooks.detail.token")}>
          <CopyField
            value={webhook.token}
            copyLabel={t("webhooks.detail.copyToken")}
          />
        </LabeledField>
      ) : null}
      <LabeledField label={t("webhooks.detail.example")}>
        <Box position="relative">
          <Box
            as="pre"
            data-cy="pipeline-webhook-example"
            bg="bg.ink"
            color="text.onInk"
            borderRadius="lg"
            textStyle="mono"
            fontSize="xs"
            lineHeight="1.7"
            p="3.5"
            pr="10"
            whiteSpace="pre-wrap"
            wordBreak="break-all"
          >
            {example}
          </Box>
          <CopyButton
            value={example}
            ariaLabel={t("webhooks.detail.copyExample")}
            position="absolute"
            top="1.5"
            right="1.5"
            size="xs"
            color="text.rail"
            _hover={{ color: "text.onInk", bg: "border.rail" }}
          />
        </Box>
      </LabeledField>
    </Stack>
  );
}
