import { Flex } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { HomeDealTotalDTO, HomeOverviewDTO } from "@kacto/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { pipelinePath } from "@/modules/pipeline";
import {
  FiUsers,
  FiBriefcase,
  FiCheckCircle,
  FiActivity,
} from "@/design-system/foundations/icons";
import { formatCents } from "@/shared/utils/currency/money";
import { MetricCard } from "./MetricCard";

const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

export function PeriodMetrics({
  data,
  days,
  pipelineId,
}: {
  data: HomeOverviewDTO;
  days: number;
  pipelineId?: string;
}) {
  const { t, i18n } = useTranslation("home");
  const { contacts, pipeline } = data;
  const board = pipelinePath(pipelineId);
  if (!contacts && !pipeline) return null;
  const created = pipeline?.created?.slice(-days) ?? [];
  const won = pipeline?.won.slice(-days) ?? [];
  const wins = sum(won.map((d) => d.count));
  const losses = sum(pipeline?.lost?.slice(-days) ?? []);
  const closed = wins + losses;
  const amount = (totals: HomeDealTotalDTO[]) =>
    totals.some((d) => d.valueCents !== null)
      ? formatCents(sum(totals.map((d) => d.valueCents ?? 0)))
      : t("noValue");

  return (
    <Flex gap={{ base: 4, md: 5, xl: 6 }} wrap="wrap">
      {contacts && (
        <MetricCard
          to={ROUTE_PATHS.contacts}
          label={t("newContacts")}
          icon={FiUsers}
          color="text.brand"
          series={contacts.created.slice(-days)}
          detail={t("base", {
            total: contacts.total.toLocaleString(i18n.language),
          })}
        />
      )}
      {pipeline && (
        <>
          <MetricCard
            to={board}
            label={t("newDeals")}
            icon={FiBriefcase}
            color="border.brand"
            series={created.map((d) => d.count)}
            detail={amount(created)}
          />
          <MetricCard
            to={pipelineId ? `${board}?status=WON` : board}
            label={t("won")}
            icon={FiCheckCircle}
            color="status.success.fg"
            series={won.map((d) => d.count)}
            detail={amount(won)}
          />
          <MetricCard
            to={board}
            label={t("winRate")}
            icon={FiActivity}
            color="status.success.fg"
            rate={closed ? wins / closed : null}
            detail={
              closed
                ? [
                    t("pipeline:deals.won", { count: wins }),
                    t("pipeline:deals.lost", { count: losses }),
                  ].join(" · ")
                : t("noClosed")
            }
          />
        </>
      )}
    </Flex>
  );
}
