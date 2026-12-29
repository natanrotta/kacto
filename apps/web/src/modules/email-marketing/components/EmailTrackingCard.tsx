import { Box, Button, chakra, Flex, Text } from "@chakra-ui/react";

import { CopyButton } from "@/design-system/actions/CopyButton";
import { Notice } from "@/design-system/feedback/Notice";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge, type StatusTone } from "@/design-system/data/StatusBadge";

import { useEmailTrackingCardController } from "@/modules/email-marketing/hooks/useEmailTrackingCardController";
import type { TrackingState } from "@/modules/email-marketing/hooks/useEmailTrackingCardController";

const TONES: Record<TrackingState, StatusTone> = {
  active: "success",
  pending: "warning",
  inactive: "neutral",
};

/** Aberturas e cliques: the domain's tracking at MillionSend. "Ativar" turns
 *  it on (`links` subdomain), the CNAME to create follows, "Verificar" reads
 *  it again. */
export function EmailTrackingCard() {
  const { t, showSuccess, query, enable, tracking, verify, state, recordTone } =
    useEmailTrackingCardController();

  return (
    <Panel
      title={t("connection.tracking.title")}
      description={t("connection.tracking.description")}
      data-cy="email-tracking-card"
      actions={
        tracking && state ? (
          <Flex align="center" gap="2">
            <StatusBadge
              status={TONES[state]}
              label={t(`connection.tracking.${state}`)}
            />
            {state === "inactive" ? (
              <Button
                size="xs"
                loading={enable.isPending}
                onClick={() =>
                  enable.mutate(undefined, {
                    onSuccess: () =>
                      showSuccess(t("connection.tracking.enabled")),
                  })
                }
                data-cy="email-tracking-enable"
              >
                {t("connection.tracking.enable")}
              </Button>
            ) : null}
            {state === "pending" ? (
              <Button
                size="xs"
                variant="outline"
                loading={query.isFetching}
                onClick={() => void verify()}
                data-cy="email-tracking-verify"
              >
                {t("connection.tracking.verify")}
              </Button>
            ) : null}
          </Flex>
        ) : undefined
      }
    >
      <Flex direction="column" gap="3" px="5" py="5">
        {query.isError ? (
          <Notice tone="error">{t("connection.tracking.loadError")}</Notice>
        ) : null}

        {tracking?.record && state !== "inactive" ? (
          <>
            <Text fontSize="xs" color="text.secondary">
              {t("connection.tracking.record", { domain: tracking.domain })}
            </Text>
            <Box
              overflowX="auto"
              borderWidth="1px"
              borderColor="border.subtle"
              borderRadius="lg"
            >
              <chakra.table w="full" fontSize="sm" data-cy="email-tracking-dns">
                <chakra.thead bg="bg.sunken">
                  <chakra.tr>
                    {(
                      ["name", "type", "value", "recordStatusLabel"] as const
                    ).map((key) => (
                      <chakra.th
                        key={key}
                        textAlign="left"
                        px="3"
                        py="2"
                        fontSize="xs"
                        fontWeight="500"
                        color="text.muted"
                      >
                        {t(`connection.tracking.${key}`)}
                      </chakra.th>
                    ))}
                  </chakra.tr>
                </chakra.thead>
                <chakra.tbody>
                  <chakra.tr borderTopWidth="1px" borderColor="border.subtle">
                    <chakra.td px="3" py="2">
                      <Flex
                        align="center"
                        gap="1"
                        textStyle="mono"
                        fontSize="xs"
                      >
                        {tracking.record.name}
                        <CopyButton
                          value={tracking.record.name}
                          ariaLabel={t("connection.tracking.copyName")}
                          size="2xs"
                          variant="ghost"
                        />
                      </Flex>
                    </chakra.td>
                    <chakra.td px="3" py="2" textStyle="mono" fontSize="xs">
                      {tracking.record.type}
                    </chakra.td>
                    <chakra.td px="3" py="2">
                      <Flex
                        align="center"
                        gap="1"
                        textStyle="mono"
                        fontSize="xs"
                      >
                        {tracking.record.value}
                        <CopyButton
                          value={tracking.record.value}
                          ariaLabel={t("connection.tracking.copyValue")}
                          size="2xs"
                          variant="ghost"
                        />
                      </Flex>
                    </chakra.td>
                    <chakra.td px="3" py="2">
                      <StatusBadge
                        status={recordTone}
                        label={t(
                          `connection.tracking.recordStatus.${tracking.record.status}`,
                          {
                            defaultValue: tracking.record.status,
                          },
                        )}
                      />
                    </chakra.td>
                  </chakra.tr>
                </chakra.tbody>
              </chakra.table>
            </Box>
          </>
        ) : null}
        {!tracking?.record || state === "inactive" ? (
          <Text fontSize="sm" color="text.muted">
            {t("connection.tracking.inactiveHelp")}
          </Text>
        ) : null}
      </Flex>
    </Panel>
  );
}
