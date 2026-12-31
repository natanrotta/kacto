import { ToneTile } from "@/design-system/layout/ToneTile";
import { memo } from "react";
import { Button, Flex, Stack, Text } from "@chakra-ui/react";

import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import {
  FiEdit2,
  FiWebhook,
  FiPause,
  FiPlay,
  FiSend,
  FiTrash2,
} from "@/design-system/foundations/icons";

import { useAccountWebhookRowController } from "@/modules/webhooks/hooks/useAccountWebhookRowController";
import type { AccountWebhookRowProps } from "@/modules/webhooks/hooks/useAccountWebhookRowController";

/** One webhook: where it posts, what it hears, whether it runs, and what it
 *  never took. */
export const AccountWebhookRow = memo(function AccountWebhookRow(
  props: AccountWebhookRowProps,
) {
  const {
    webhook,
    onEdit,
    onDelete,
    onShowFailed,
    t,
    update,
    test,
    paused,
    pipelineIds,
    eventTypes,
    failed,
    address,
    host,
    setPaused,
    handleTest,
  } = useAccountWebhookRowController(props);

  return (
    <Flex
      as="li"
      align="center"
      gap="3"
      wrap="wrap"
      px="4"
      py="3.5"
      borderTopWidth="1px"
      borderColor="border.subtle"
      _first={{ borderTopWidth: 0 }}
      data-cy="account-webhook"
    >
      <Flex align="center" gap="3" flex="1 1 300px" minW={0}>
        <ToneTile icon={FiWebhook} tone="info" />
        <Stack gap="0.5" flex="1" minW={0}>
          <Text fontWeight="semibold" fontSize="sm" truncate title={host}>
            {host}
          </Text>
          {address !== host && (
            <Text
              textStyle="mono"
              fontSize="xs"
              color="text.muted"
              truncate
              maxW="64ch"
              title={webhook.url}
            >
              {address}
            </Text>
          )}
          {paused && paused.reason !== "manual" ? (
            <Text fontSize="xs" color="status.error.fg">
              {t(`row.reason.${paused.reason}`)}
            </Text>
          ) : null}
        </Stack>
      </Flex>
      <Flex align="center" gap="3" flex="0 1 auto" wrap="wrap">
        <Text minW={{ lg: "150px" }} fontSize="xs" color="text.secondary">
          {t("row.events", { count: eventTypes.length })}
          {pipelineIds.length > 0
            ? ` · ${t("row.pipelines", { count: pipelineIds.length })}`
            : ""}
        </Text>
        <StatusBadge
          status={
            !paused
              ? "success"
              : paused.reason === "manual"
                ? "neutral"
                : "error"
          }
          label={t(paused ? "row.paused" : "row.active")}
        />
      </Flex>
      <Flex
        align="center"
        gap="1"
        ms="auto"
        justify="flex-end"
        minW={{ lg: "130px" }}
      >
        {failed > 0 ? (
          <Button
            variant="outline"
            size="xs"
            flexShrink={0}
            onClick={() => onShowFailed(webhook)}
          >
            {t("row.failed", { count: failed })}
          </Button>
        ) : null}
        {paused && webhook.url ? (
          <Button
            size="xs"
            flexShrink={0}
            loading={update.isPending}
            onClick={() => setPaused(false)}
            aria-label={t("row.resumeLabel", { address })}
          >
            {t("row.resume")}
          </Button>
        ) : null}
        <ActionMenu
          triggerLabel={t("row.actions", { address })}
          items={[
            {
              label: t("row.edit"),
              icon: FiEdit2,
              onClick: () => onEdit(webhook),
            },
            {
              label: t("test.action"),
              icon: FiSend,
              onClick: handleTest,
              isDisabled: !webhook.url || test.isPending,
            },
            paused
              ? {
                  label: t("row.resume"),
                  icon: FiPlay,
                  isDisabled: !webhook.url,
                  onClick: () => setPaused(false),
                }
              : {
                  label: t("row.pause"),
                  icon: FiPause,
                  onClick: () => setPaused(true),
                },
            {
              label: t("row.delete"),
              icon: FiTrash2,
              onClick: () => onDelete(webhook),
              isDanger: true,
            },
          ]}
        />
      </Flex>
    </Flex>
  );
});
