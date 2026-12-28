import { FiWebhook, FiFilter, FiRefreshCw } from "@/shared/components/icons";
import { EventSummary } from "./EventSummary";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { useState, type ReactNode } from "react";
import {
  Box,
  Button,
  Flex,
  Input,
  Link,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type {
  EventDecisionTrace,
  EventOperationsFilter,
  EventOperationRow,
} from "@pingo/shared-types";
import { Notice } from "@/shared/components/ui/Notice";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";
import { useEventOperations } from "@/modules/webhooks/application/query/useAccountWebhooks";

const views = [
  "queue",
  "history",
  "events",
  "works",
  "inbox",
  "changes",
] as const;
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

export function EventOperationsPanel({
  account,
  switcher,
}: {
  account: string;
  switcher: ReactNode;
}) {
  const [advanced, setAdvanced] = useState(false);
  const { t, i18n } = useTranslation("webhooks");
  const [view, setView] = useState<EventOperationsFilter["view"]>("queue");
  const [filters, setFilters] = useState<Omit<EventOperationsFilter, "view">>(
    {},
  );
  const [search, setSearch] = useState("");
  const [eventId, setEventId] = useState("");
  const [pages, setPages] = useState<{ before: string; beforeId: string }[]>(
    [],
  );
  const query = useEventOperations(account, {
    view,
    ...(eventId && { eventId }),
    ...filters,
    ...pages[pages.length - 1],
  });
  const data = query.data;
  const date = (value: string) => new Date(value).toLocaleString(i18n.language);
  const last = data?.items[data.items.length - 1];
  const show = (next: EventOperationsFilter["view"], id = eventId) => {
    setFilters({});
    setView(next);
    setSearch(id);
    setEventId(id);
    setPages([]);
  };
  return (
    <Stack gap="0" data-cy="event-operations">
      <Flex
        align="center"
        justify="space-between"
        gap="3"
        wrap="wrap"
        px="4"
        py="3"
        borderBottomWidth="1px"
        borderColor="border.subtle"
      >
        <Flex align="center" gap="2" wrap="wrap">
          <Button
            size="sm"
            variant="outline"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <FiRefreshCw />
            {t("ops.refresh")}
          </Button>
          {data && !data.trace && (
            <Text fontSize="xs" color="text.muted">
              {t("ops.snapshot", { date: date(data.observedAt) })}
            </Text>
          )}
        </Flex>
        {switcher}
      </Flex>
      {data && !data.trace && (
        <EventSummary
          counts={data.counts}
          oldest={data.oldestPendingAt ? date(data.oldestPendingAt) : null}
        />
      )}
      <Stack gap="4" p="4">
        <Flex align="center" gap="1" wrap="wrap">
          {views.map((key) => (
            <Button
              size="sm"
              key={key}
              aria-pressed={key === view}
              variant={view === key ? "subtle" : "ghost"}
              bg={view === key ? "status.info.bg" : undefined}
              color={view === key ? "status.info.fg" : "text.secondary"}
              onClick={() => show(key)}
            >
              {t(`ops.${key}`)}
            </Button>
          ))}
        </Flex>
        <form
          key={view + JSON.stringify(filters)}
          onSubmit={(e) => {
            e.preventDefault();
            show(view, search.trim());
            const form = new FormData(e.currentTarget);
            const value = (name: string) => String(form.get(name) ?? "").trim();
            setFilters({
              ...(value("destinationId") && {
                destinationId: value("destinationId"),
              }),
              ...(value("eventType") && { eventType: value("eventType") }),
              ...(value("state") && { state: value("state") }),
              ...(value("httpCode") && { httpCode: Number(value("httpCode")) }),
            });
          }}
        >
          <Flex gap="2" wrap="wrap">
            <Input
              size="sm"
              flex="1 1 230px"
              maxW={{ md: "330px" }}
              minW={0}
              maxLength={256}
              aria-label={t("ops.search")}
              placeholder={t("ops.search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button
              size="sm"
              type="button"
              variant="outline"
              aria-expanded={advanced}
              onClick={() => setAdvanced(!advanced)}
            >
              <FiFilter />
              {t("ops.filters")}
              {Object.keys(filters).length
                ? " (" + Object.keys(filters).length + ")"
                : ""}
            </Button>
            <Button size="sm" type="submit" variant="outline">
              {t("ops.apply")}
            </Button>
            {eventId || Object.keys(filters).length ? (
              <Button size="sm" variant="ghost" onClick={() => show(view, "")}>
                {t("ops.clear")}
              </Button>
            ) : null}
          </Flex>
          <SimpleGrid
            columns={{ base: 1, md: 2, xl: 4 }}
            gap="3"
            mt="3"
            hidden={!advanced}
          >
            {(["destinationId", "state", "eventType", "httpCode"] as const).map(
              (name) =>
                (name === "httpCode" && !["queue", "history"].includes(view)) ||
                (name === "eventType" &&
                  ["history", "works"].includes(view)) ? null : (
                  <Stack
                    as="label"
                    key={name}
                    gap="1"
                    fontSize="xs"
                    color="text.secondary"
                  >
                    {t(`ops.${name}`)}
                    <Input
                      name={name}
                      size="sm"
                      flex="1"
                      minW="32"
                      type={name === "httpCode" ? "number" : "text"}
                      min={100}
                      max={599}
                      maxLength={
                        name === "state" ? 48 : name === "eventType" ? 128 : 256
                      }
                      placeholder={t(`ops.${name}`)}
                      aria-label={t(`ops.${name}`)}
                      defaultValue={filters[name] ?? ""}
                    />
                  </Stack>
                ),
            )}
          </SimpleGrid>
        </form>
        {query.isError ? (
          <Notice tone="error" title={t("ops.error")}>
            {t("ops.refresh")}
          </Notice>
        ) : null}
        {query.isPending ? <Text role="status">{t("ops.loading")}</Text> : null}
        {data ? (
          <>
            {data.trace ? (
              <Stack gap="2">
                <Text fontSize="xs" color="text.muted">
                  {t("ops.observed", { date: date(data.observedAt) })}
                </Text>
                <Trace entries={data.trace.entries} date={date} />
                {data.trace.hasMore ? (
                  <Text fontSize="xs" color="text.muted">
                    {t("ops.moreEntries")}
                  </Text>
                ) : null}
              </Stack>
            ) : null}
            {data.items.length === 0 ? (
              <EmptyState
                size="sm"
                icon={FiWebhook}
                title={t(data.trace ? "ops.noAttempts" : "ops.empty")}
                description={t(`ops.about.${view}`)}
              />
            ) : (
              <Text fontSize="sm" fontWeight="medium">
                {t(`ops.about.${view}`)}
              </Text>
            )}
            <Box as="ul" listStyleType="none">
              {data.items.map((row) => (
                <Operation
                  key={row.id}
                  row={row}
                  date={date}
                  onTrace={() =>
                    show(
                      "history",
                      row.destination === "account_event"
                        ? row.id
                        : row.eventId,
                    )
                  }
                  trace={
                    !["inbox", "changes"].includes(view) &&
                    (view !== "history" || !eventId)
                  }
                  changes={view === "changes"}
                />
              ))}
            </Box>
            {pages.length || data.hasMore ? (
              <Flex justify="space-between">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pages.length}
                  onClick={() => setPages(pages.slice(0, -1))}
                >
                  {t("ops.previous")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!last || !data.hasMore}
                  onClick={() =>
                    last &&
                    setPages([...pages, { before: last.at, beforeId: last.id }])
                  }
                >
                  {t("ops.next")}
                </Button>
              </Flex>
            ) : null}
          </>
        ) : null}
      </Stack>
    </Stack>
  );
}

function Operation({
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

function Trace({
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
