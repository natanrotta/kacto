import { Button, Flex, SimpleGrid, Text } from "@chakra-ui/react";

import {
  EMAIL_WEBHOOK_EVENTS,
  EMAIL_WEBHOOK_UNUSED_EVENTS,
} from "@kacto/shared-types";
import { CopyField } from "@/design-system/forms/CopyField";
import { InfoRow } from "@/design-system/data/InfoRow";
import { Notice } from "@/design-system/feedback/Notice";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { formatDateTime } from "@/shared/utils/date/date";
import type { EmailWebhookStatus } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useEmailWebhookCardController } from "@/modules/email-marketing/hooks/useEmailWebhookCardController";

function EventList({ events }: { events: readonly string[] }) {
  return (
    <Flex gap="1.5" wrap="wrap">
      {events.map((event) => (
        <Text
          key={event}
          as="span"
          textStyle="mono"
          fontSize="xs"
          px="1.5"
          py="0.5"
          borderRadius="sm"
          bg="bg.sunken"
          color="text.secondary"
        >
          {event}
        </Text>
      ))}
    </Flex>
  );
}

/** Kacto CRM's webhook at MillionSend: where it delivers, when the last event
 *  came, what it sends, and "Registrar de novo" (a new secret). */
export function EmailWebhookCard(props: { webhook: EmailWebhookStatus }) {
  const { webhook, t, showSuccess, register, isRegistered } =
    useEmailWebhookCardController(props);

  return (
    <Panel
      title={t("connection.webhook.title")}
      description={t("connection.webhook.description")}
      data-cy="email-webhook-card"
      actions={
        <Flex align="center" gap="2">
          <StatusBadge
            status={isRegistered ? "success" : "warning"}
            label={
              isRegistered
                ? t("connection.webhook.registeredAt") +
                  " " +
                  formatDateTime(webhook.registeredAt as string)
                : t("connection.webhook.notRegistered")
            }
          />
          <Button
            size="xs"
            variant="outline"
            loading={register.isPending}
            onClick={() =>
              register.mutate(undefined, {
                onSuccess: () =>
                  showSuccess(t("connection.webhook.registered")),
              })
            }
            data-cy="email-webhook-register"
          >
            {t("connection.webhook.register")}
          </Button>
        </Flex>
      }
    >
      <Flex direction="column" gap="3" px="5" py="5">
        {webhook.problem ? (
          <Notice
            tone={
              webhook.problem === "public_url_unusable" ? "warning" : "error"
            }
          >
            {t(`connection.webhook.problems.${webhook.problem}`, {
              reason: webhook.problemReason ?? "—",
            })}
          </Notice>
        ) : null}

        <SimpleGrid columns={{ base: 1, md: 2 }} gap="3">
          {webhook.url ? (
            <CopyField
              label={t("connection.webhook.url")}
              value={webhook.url}
              copyLabel={t("connection.webhook.copy")}
            />
          ) : (
            <InfoRow
              label={t("connection.webhook.url")}
              value={t("connection.webhook.noUrl")}
            />
          )}
          <InfoRow
            label={t("connection.webhook.lastEvent")}
            value={
              webhook.lastEventAt
                ? formatDateTime(webhook.lastEventAt)
                : t("connection.webhook.never")
            }
          />
        </SimpleGrid>

        <Flex direction="column" gap="1.5">
          <Text fontSize="xs" color="text.muted">
            {t("connection.webhook.events")}
          </Text>
          <EventList events={EMAIL_WEBHOOK_EVENTS} />
          <Text fontSize="xs" color="text.muted" mt="1">
            {t("connection.webhook.unusedEvents")}
          </Text>
          <EventList events={EMAIL_WEBHOOK_UNUSED_EVENTS} />
        </Flex>
      </Flex>
    </Panel>
  );
}
