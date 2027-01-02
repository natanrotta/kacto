import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import {
  FiWebhook,
  FiFilter,
  FiRefreshCw,
} from "@/design-system/foundations/icons";
import { EventSummary } from "@/modules/webhooks/components/EventSummary";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterModal } from "@/design-system/overlays/FilterModal";
import { type ReactNode, useId, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Input,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";

import { Notice } from "@/design-system/feedback/Notice";

import { useEventOperationsPanelController } from "@/modules/webhooks/hooks/useEventOperationsPanelController";
import { Operation, Trace } from "./EventOperationDetails";

const views = [
  "queue",
  "history",
  "events",
  "works",
  "inbox",
  "changes",
] as const;

export function EventOperationsPanel(props: {
  account: string;
  switcher: ReactNode;
}) {
  const filterId = useId();
  const [resetKey, setResetKey] = useState(0);
  const {
    switcher,
    advanced,
    setAdvanced,
    t,
    view,
    filters,
    setFilters,
    search,
    setSearch,
    eventId,
    pages,
    setPages,
    query,
    data,
    date,
    last,
    show,
  } = useEventOperationsPanelController(props);
  const phase = useLoadingPhase(query.isPending);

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
          onSubmit={(e) => {
            e.preventDefault();
            show(view, search.trim());
            setFilters(filters);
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
              aria-haspopup="dialog"
              aria-expanded={advanced}
              onClick={() => {
                setResetKey(0);
                setAdvanced(true);
              }}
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
        </form>
        {advanced && (
          <FilterModal
            title={t("ops.filters")}
            isOpen
            onClose={() => setAdvanced(false)}
            primaryActionFormId={filterId}
            onClear={() => setResetKey((key) => key + 1)}
          >
            <form
              id={filterId}
              key={resetKey}
              onSubmit={(e) => {
                e.preventDefault();
                show(view, search.trim());
                setAdvanced(false);
                const form = new FormData(e.currentTarget);
                const value = (name: string) =>
                  String(form.get(name) ?? "").trim();
                setFilters({
                  ...(value("destinationId") && {
                    destinationId: value("destinationId"),
                  }),
                  ...(value("eventType") && { eventType: value("eventType") }),
                  ...(value("state") && { state: value("state") }),
                  ...(value("httpCode") && {
                    httpCode: Number(value("httpCode")),
                  }),
                });
              }}
            >
              <SimpleGrid columns={{ base: 1, sm: 2 }} gap="3">
                {(
                  ["destinationId", "state", "eventType", "httpCode"] as const
                ).map((name) =>
                  (name === "httpCode" &&
                    !["queue", "history"].includes(view)) ||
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
                          name === "state"
                            ? 48
                            : name === "eventType"
                              ? 128
                              : 256
                        }
                        placeholder={t(`ops.${name}`)}
                        aria-label={t(`ops.${name}`)}
                        defaultValue={resetKey ? "" : (filters[name] ?? "")}
                      />
                    </Stack>
                  ),
                )}
              </SimpleGrid>
            </form>
          </FilterModal>
        )}
        {phase === "ready" && query.isError ? (
          <Notice tone="error" title={t("ops.error")}>
            {t("ops.refresh")}
          </Notice>
        ) : null}
        {phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack gap="2">
              <Text role="status">{t("ops.loading")}</Text>
              <Skeleton h="12" />
              <Skeleton h="12" />
            </Stack>
          </DelayedSkeleton>
        ) : data ? (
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
