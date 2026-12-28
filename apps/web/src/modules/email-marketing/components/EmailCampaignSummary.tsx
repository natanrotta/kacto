import type { ReactNode } from "react";
import { Box, Button, Flex, Grid, SimpleGrid, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiChevronRight } from "@/design-system/foundations/icons";

import { EmailMissingVariables } from "@/modules/email-marketing/components/EmailMissingVariables";
import { EmailPlaceholders } from "@/modules/email-marketing/components/EmailPlaceholders";

import { formatRate } from "@/modules/email-marketing/utils/campaignMetrics";
import { useEmailCampaignSummaryController } from "@/modules/email-marketing/hooks/useEmailCampaignSummaryController";
import type { EmailCampaignSummaryProps } from "@/modules/email-marketing/hooks/useEmailCampaignSummaryController";

/** The dot of each number: sent (blue), delivered (green), opened (violet),
 *  clicked (pink). */
const DOTS = {
  sent: "status.info.solid",
  delivered: "status.success.solid",
  opened: "status.warning.solid",
  clicked: "tag.pink",
} as const;

interface MetricProps {
  metric: keyof typeof DOTS;
  label: string;
  /** `null`: not measured, as the opens of raw text. */
  value: number | null;
  detail: string;
}

function Metric({ metric, label, value, detail }: MetricProps) {
  const { t } = useTranslation("emailMarketing");
  return (
    <Flex
      direction="column"
      gap="0.5"
      px="5"
      py="4"
      minW={0}
      data-cy={`email-metric-${metric}`}
    >
      <Flex align="center" gap="2">
        <Box boxSize="2" borderRadius="full" bg={DOTS[metric]} aria-hidden />
        <Text fontSize="sm" color="text.secondary">
          {label}
        </Text>
      </Flex>
      <Text fontSize="2xl" fontWeight="600" fontVariantNumeric="tabular-nums">
        {value ?? "—"}
      </Text>
      <Text fontSize="xs" color="text.muted" truncate>
        {value === null ? t("detail.metrics.notMeasured") : detail}
      </Text>
    </Flex>
  );
}

/** Resumo: sent → delivered → opened → clicked with their rates, the
 *  problems as a share of what was sent, and what the campaign sends. */
export function EmailCampaignSummary(props: EmailCampaignSummaryProps) {
  const {
    campaign,
    onOpenTemplate,
    t,
    template,
    metrics,
    rates,
    problems,
    notes,
  } = useEmailCampaignSummaryController(props);

  return (
    <Flex direction="column" gap="6" px="6" py="5">
      {notes.length > 0 ? (
        <Text fontSize="sm" color="text.secondary">
          {notes.join(" · ")}
        </Text>
      ) : null}

      <EmailPlaceholders template={template} />
      <EmailMissingVariables missing={campaign.missingVariables} />

      <SimpleGrid
        columns={{ base: 2, md: 4 }}
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="xl"
        overflow="hidden"
        css={{
          "& > * + *": { borderLeftWidth: "1px", borderColor: "border.subtle" },
        }}
        data-cy="email-funnel"
      >
        <Metric
          metric="sent"
          label={t("detail.metrics.sent")}
          value={metrics.sent}
          detail={t("detail.metrics.ofAudience", { count: metrics.audience })}
        />
        <Metric
          metric="delivered"
          label={t("detail.metrics.delivered")}
          value={metrics.delivered}
          detail={t("detail.metrics.ofSent", {
            rate: formatRate(rates.delivered),
          })}
        />
        <Metric
          metric="opened"
          label={t("detail.metrics.opened")}
          value={metrics.opened}
          detail={t("detail.metrics.ofDelivered", {
            rate: formatRate(rates.opened),
          })}
        />
        <Metric
          metric="clicked"
          label={t("detail.metrics.clicked")}
          value={metrics.clicked}
          detail={t("detail.metrics.ofDelivered", {
            rate: formatRate(rates.clicked),
          })}
        />
      </SimpleGrid>

      <Flex direction="column" gap="3">
        <Flex align="baseline" gap="2">
          <Text as="h3" textStyle="sectionTitle" color="text.primary">
            {t("detail.metrics.problemsTitle")}
          </Text>
          <Text fontSize="sm" color="text.muted">
            {t("detail.metrics.problemShare", {
              rate: formatRate(problems.share),
            })}
          </Text>
        </Flex>
        <SimpleGrid
          columns={{ base: 2, md: 3, lg: 6 }}
          gap="2"
          data-cy="email-problems"
        >
          {problems.items.map((problem) => (
            <Flex
              key={problem.key}
              align="center"
              justify="space-between"
              gap="2"
              px="3.5"
              py="2.5"
              borderRadius="lg"
              bg="bg.sunken"
              minW={0}
            >
              <Text fontSize="sm" color="text.secondary" truncate>
                {t(`detail.metrics.problems.${problem.key}`)}
              </Text>
              <Text
                fontSize="sm"
                fontWeight="600"
                fontVariantNumeric="tabular-nums"
              >
                {problem.count}
              </Text>
            </Flex>
          ))}
        </SimpleGrid>
      </Flex>

      <Flex direction="column" gap="3">
        <Flex align="center" justify="space-between" gap="2">
          <Text as="h3" textStyle="sectionTitle" color="text.primary">
            {t("detail.content")}
          </Text>
          {campaign.templateDeleted ? null : (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => onOpenTemplate(campaign.templateId)}
              data-cy="email-campaign-view-template"
            >
              {t("detail.viewTemplate")}
              <FiChevronRight />
            </Button>
          )}
        </Flex>
        <Box borderWidth="1px" borderColor="border.subtle" borderRadius="xl">
          <ContentRow label={t("campaigns.template")}>
            {campaign.templateDeleted
              ? t("detail.templateDeleted", { name: campaign.templateName })
              : campaign.templateName}
          </ContentRow>
          <ContentRow label={t("editor.formatLabel")}>
            {t(`editor.formats.${campaign.format}`)}
          </ContentRow>
          {campaign.fromName ? (
            <ContentRow label={t("connection.fromName")}>
              {campaign.fromName}
            </ContentRow>
          ) : null}
          {campaign.replyTo ? (
            <ContentRow label={t("connection.replyTo")}>
              {campaign.replyTo}
            </ContentRow>
          ) : null}
          <ContentRow label={t("editor.subject")} isLast>
            {campaign.subject ?? t("detail.subjectOnStart")}
          </ContentRow>
        </Box>
      </Flex>
    </Flex>
  );
}

function ContentRow({
  label,
  children,
  isLast = false,
}: {
  label: string;
  children: ReactNode;
  isLast?: boolean;
}) {
  return (
    <Grid
      templateColumns="160px minmax(0, 1fr)"
      gap="4"
      px="5"
      py="3.5"
      borderBottomWidth={isLast ? 0 : "1px"}
      borderColor="border.subtle"
    >
      <Text fontSize="sm" color="text.muted">
        {label}
      </Text>
      <Text fontSize="sm" color="text.primary">
        {children}
      </Text>
    </Grid>
  );
}
