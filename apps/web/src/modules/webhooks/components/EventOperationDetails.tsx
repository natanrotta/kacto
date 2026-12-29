import { Button, Flex, Link, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type {
  EventDecisionTrace,
  EventOperationRow,
} from "@kacto/shared-types";

import { StatusBadge } from "@/design-system/data/StatusBadge";

const tone = (state: string) =>
  ["applied", "accepted", "confirmed", "done", "routed"].includes(state)
    ? "success"
    : [
          "failed",
          "expired",
          "interrupted",
          "overdue",
          "quarantined",
          "no_answer",
        ].includes(state)
      ? "error"
      : ["waiting", "leased", "retry", "blocked", "suspended", "held"].includes(
            state,
          )
        ? "warning"
        : "neutral";

export function Operation({
  row,
  date,
  onTrace,
  trace,
  changes,
}: {
  row: EventOperationRow;
  date: (v: string) => string;
  onTrace: () => void;
  trace: boolean;
  changes: boolean;
}) {
  const { t } = useTranslation("webhooks");
  const state = row.error === "outcome_unknown" ? "unknown" : row.state;
  return (
    <Stack
      as="li"
      borderTopWidth="1px"
      borderColor="border.subtle"
      py="3"
      gap="1"
      fontSize="xs"
      overflowWrap="anywhere"
    >
      <Flex gap="2" wrap="wrap" align="center">
        <StatusBadge
          status={tone(state)}
          label={t(`ops.states.${state}`, {
            defaultValue: t("ops.states.unknown"),
          })}
        />
        <Text fontWeight="semibold">
          {row.eventType ??
            t(`ops.targets.${row.destination}`, {
              defaultValue: row.destination,
            })}
        </Text>
        <Text>{date(row.at)}</Text>
        {row.attempt !== null ? (
          <Text>
            {t("ops.attempt", {
              cycle: row.cycle ?? "—",
              attempt: row.attempt,
            })}
          </Text>
        ) : null}
        {row.httpCode ? <Text>HTTP {row.httpCode}</Text> : null}
        {row.error ? <Text color="status.error.fg">{row.error}</Text> : null}
        {trace ? (
          <Button size="xs" variant="ghost" ms="auto" onClick={onTrace}>
            {t("ops.trace")}
          </Button>
        ) : null}
      </Flex>
      <Text>
        {changes ? (
          t("ops.revision", {
            id: row.id.replace(/^0+/, ""),
            operator: row.eventId,
          })
        ) : (
          <>
            {t("ops.event")} {row.eventId}
          </>
        )}
      </Text>
      <Text color="text.muted">
        {t(`ops.targets.${row.destination}`, { defaultValue: row.destination })}{" "}
        {row.destinationId}{" "}
        {row.deliveryId ? t("ops.delivery", { id: row.deliveryId }) : null}
      </Text>
      {row.blockedBy ? (
        <Text>{t("ops.blocker", { id: row.blockedBy })}</Text>
      ) : null}
      <Flex gap="3" wrap="wrap">
        {row.nextAt ? (
          <Text>{t("ops.due", { date: date(row.nextAt) })}</Text>
        ) : null}
        {row.finishedAt ? (
          <Text>{t("ops.end", { date: date(row.finishedAt) })}</Text>
        ) : null}
        {row.confirmedAt ? (
          <Text>{t("ops.confirmed", { date: date(row.confirmedAt) })}</Text>
        ) : null}
      </Flex>
    </Stack>
  );
}

export function Trace({
  entries,
  date,
}: {
  entries: EventDecisionTrace[];
  date: (value: string) => string;
}) {
  const { t } = useTranslation("webhooks");
  const { t: ai } = useTranslation("aiActions");
  // One event can notify several agents. Conversely a work can group
  // several events. Show each decision and each work just once.
  const events = new Map<string, EventDecisionTrace>();
  const works = new Map<string, NonNullable<EventDecisionTrace["work"]>>();
  for (const entry of entries) {
    events.set(entry.eventId, entry);
    if (entry.work) works.set(entry.work.id, entry.work);
  }
  return (
    <Stack
      gap="2"
      p="3"
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="md"
      minW="0"
      overflowWrap="anywhere"
      fontSize="sm"
    >
      {[...events.values()].map(
        ({ eventId, eventType, createdAt, decision }) => (
          <Stack key={eventId} gap="1">
            <Flex wrap="wrap" gap="2" align="center">
              <Text fontWeight="semibold">
                {t("events." + eventType, { defaultValue: eventType })}
              </Text>
              <Text fontSize="xs" color="text.muted">
                {date(createdAt)} · {eventId}
              </Text>
            </Flex>
            {decision ? (
              <Stack gap="1">
                <Flex gap="2" wrap="wrap" align="center">
                  <Text fontWeight="medium">
                    {ai(
                      decision.reason === "priority"
                        ? "op.chosen"
                        : "op." + decision.reason,
                    )}
                  </Text>
                  {decision.ownerName ? (
                    <Text>
                      {ai(
                        decision.mode === "compare"
                          ? "op.prediction"
                          : "op.owner",
                      )}{" "}
                      · {decision.ownerName}
                    </Text>
                  ) : null}
                </Flex>
                <Text fontSize="xs" color="text.muted">
                  {ai("op." + decision.mode)} ·{" "}
                  {ai("op.version", { v: decision.revision })} ·{" "}
                  {t("ops.decisionTime", { ms: decision.elapsedMs })}
                </Text>
              </Stack>
            ) : null}
          </Stack>
        ),
      )}
      {[...works.values()].map((work) => (
        <Stack
          key={work.id}
          gap="2"
          borderTopWidth="1px"
          borderColor="border.subtle"
          pt="2"
        >
          <Flex gap="2" align="center" wrap="wrap">
            <Text fontWeight="medium">
              {t("ops.workAgent", { name: work.agentName })}
            </Text>
            <StatusBadge
              status={tone(work.status)}
              label={t("ops.states." + work.status, {
                defaultValue: work.status,
              })}
            />
            <Text fontSize="xs" color="text.muted">
              {t("ops.attempts", { n: work.attempts })}
            </Text>
            {work.confirmedAt ? (
              <Text fontSize="xs" color="text.muted">
                {t("ops.confirmed", { date: date(work.confirmedAt) })}
              </Text>
            ) : null}
          </Flex>
          {work.hasMoreActions ? (
            <Text fontSize="xs" color="text.muted">
              {t("ops.moreActions")}
            </Text>
          ) : null}
          {work.actions.map((action) => (
            <Link
              key={action.id}
              href={`/ai-actions?tab=history&action=${encodeURIComponent(action.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              textDecoration="underline"
              fontSize="sm"
            >
              {ai("kinds." + action.kind + ".label", {
                defaultValue: action.kind,
              })}{" "}
              ·{" "}
              {ai("statuses." + action.status, { defaultValue: action.status })}
            </Link>
          ))}
          <Text fontSize="xs" color="text.muted">
            {t("ops.workId", { id: work.id })}
          </Text>
        </Stack>
      ))}
      {works.size === 0 ? (
        <Text color="text.muted">{t("ops.noWork")}</Text>
      ) : null}
    </Stack>
  );
}
