import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Box, Skeleton, Stack, Text } from "@chakra-ui/react";
import { DataTable } from "@/design-system/data/DataTable";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { AppModal } from "@/design-system/overlays/AppModal";
import { SelectField } from "@/design-system/forms/SelectField";
import { formatDateTime } from "@/shared/utils/date/date";
import { formatCents } from "@/shared/utils/currency/money";
import { useSalesMonthsController } from "../hooks/useSalesMonthsController";

export function SalesMonthsModal({ onClose }: { onClose: () => void }) {
  const { t, query, zone, zones, setZone, report, start, submit } =
    useSalesMonthsController();
  const phase = useLoadingPhase(query.isPending);
  const amount = (value: string) =>
    Number.isSafeInteger(Number(value))
      ? formatCents(Number(value))
      : t("months.cents", { value });
  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={t("months.title")}
      size="xl"
      scrollBehavior="inside"
      isLocked={start.isPending}
      primaryActionLabel={t(report?.zone ? "months.download" : "months.enable")}
      isPrimaryLoading={start.isPending}
      isPrimaryDisabled={phase !== "ready" || !report || query.isFetching}
      onPrimaryAction={submit}
    >
      {phase !== "ready" ? (
        <DelayedSkeleton phase={phase}>
          <Skeleton h="32" />
        </DelayedSkeleton>
      ) : query.isError || !report ? (
        <RetryNotice
          title={t("error.title")}
          description={t("error.description")}
          retryLabel={t("error.retry")}
          onRetry={() => void query.refetch()}
        />
      ) : !report.zone ? (
        <Stack gap="4">
          <Text>{t("months.setup")}</Text>
          <SelectField
            searchable
            label={t("months.zone")}
            value={zone}
            onChange={setZone}
            options={zones}
            isDisabled={start.isPending}
          />
        </Stack>
      ) : (
        <Stack gap="4">
          <Text color="text.secondary">
            {t("months.asOf", {
              zone: report.zone,
              at: formatDateTime(report.asOf),
            })}
          </Text>
          {report.months.length ? (
            <>
              <Text>{t("months.criterion")}</Text>
              <Box maxH="72" overflow="auto">
                <DataTable
                  ariaLabel={t("months.title")}
                  rows={report.months}
                  getRowId={(row) => row.period}
                  rowHeight="68px"
                  minWidth="500px"
                  columns={[
                    {
                      key: "period",
                      header: t("months.period"),
                      render: (row) => (
                        <Box>
                          <Text>{row.period}</Text>
                          <Text color="text.muted" fontSize="xs">
                            {t(
                              row.closed
                                ? "months.closed"
                                : row.period === report.current
                                  ? "months.open"
                                  : "months.pending",
                            )}
                          </Text>
                        </Box>
                      ),
                    },
                    {
                      key: "won",
                      header: t("months.won"),
                      align: "end",
                      render: (row) => (
                        <Box>
                          <Text>{amount(row.cents)}</Text>
                          <Text fontSize="xs">
                            {t("months.quantity", { n: row.quantity })}
                          </Text>
                        </Box>
                      ),
                    },
                    {
                      key: "adjust",
                      header: t("months.adjust"),
                      align: "end",
                      render: (row) => (
                        <Box>
                          <Text>{amount(row.adjustmentCents)}</Text>
                          <Text fontSize="xs">
                            {t("months.quantity", { n: row.adjustments })}
                          </Text>
                        </Box>
                      ),
                    },
                  ]}
                />
              </Box>
              {report.adjustments.length > 0 && (
                <Stack gap="2">
                  <Text fontWeight="semibold">{t("months.latest")}</Text>
                  <Box as="ul" ps="4">
                    {report.adjustments.map((item, i) => (
                      <Text
                        as="li"
                        key={item.recordedAt + i}
                        overflowWrap="anywhere"
                      >
                        {t("months.line", {
                          date: formatDateTime(item.recordedAt),
                          origin: item.origin,
                          reason: ["value", "reopened", "won"].includes(
                            item.reason,
                          )
                            ? t("months." + item.reason + "Reason")
                            : item.reason,
                          n: item.quantity,
                          total: amount(item.cents),
                        })}
                      </Text>
                    ))}
                  </Box>
                </Stack>
              )}
            </>
          ) : (
            <Text>{t("months.first", { first: report.first })}</Text>
          )}
        </Stack>
      )}
    </AppModal>
  );
}
