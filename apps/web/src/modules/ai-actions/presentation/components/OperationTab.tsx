import { Link } from "react-router-dom";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Icon,
  Stack,
  Text,
} from "@chakra-ui/react";
import {
  ROUTING_EVENTS,
  readableEventTypes,
  type OperationView,
  type OperationTrace,
  type RoutingEvent,
  type RoutingRule,
} from "@pingo/shared-types";
import {
  FiArrowRight,
  FiColumns,
  FiMail,
  FiMessageCircle,
  FiClock,
  FiSettings,
  FiGrid,
} from "@/shared/components/icons";
import { AgentAvatar } from "@/shared/components/ui/AgentAvatar";
import { FeatureContext } from "@/core/access/FeatureContext";
import {
  useOperation,
  useOperationChange,
} from "../../application/query/useOperation";
import { useAgentsList } from "../hooks/useAgents";
import type { Agent } from "../../domain/entities/Agent";
import { AgentModal } from "./AgentModal";
import { OperationSettings } from "./RoutingEditor";

const groups = [
  { key: "chat", icon: FiMessageCircle, palette: "teal" },
  { key: "deal", icon: FiColumns, palette: "blue" },
  { key: "email", icon: FiMail, palette: "purple" },
];
const groupOf = (e: string) =>
  e.startsWith("chat.") ? 0 : e.startsWith("email.") ? 2 : 1;
function labelFor(view: OperationView, key: string, id?: string | null) {
  return view.options[key]?.find((x) => x.id === id)?.name;
}
function Scope({ view, rule }: { view: OperationView; rule: RoutingRule }) {
  const { t } = useTranslation("aiActions");
  const labels = [
    rule.source && t("op." + rule.source),
    rule.author && t("op." + rule.author),
    rule.channel,
    ...(
      [
        "authorAgentId",
        "pipelineId",
        "deviceId",
        "campaignId",
        "webhookId",
        "fromStageId",
        "stageId",
        "transferFrom",
      ] as const
    ).map((key) =>
      rule[key]
        ? t("op." + key) +
          " · " +
          (labelFor(view, key, rule[key]) ?? t("op.removed"))
        : null,
    ),
  ];
  return (
    <Text fontSize="xs" color="text.muted">
      {labels.filter(Boolean).join(" / ") || t("op.defaultScope")} ·{" "}
      {t("op." + rule.role)} · {t("op.rank", { n: rule.priority })}
    </Text>
  );
}
function MapView({
  view,
  agents,
  edit,
}: {
  view: OperationView;
  agents: Agent[];
  edit: (a: Agent) => void;
}) {
  const { t } = useTranslation("aiActions"),
    { t: eventName } = useTranslation("webhooks");
  const features = useContext(FeatureContext);
  const visible = readableEventTypes(features, true);
  const [selected, setSelected] = useState<RoutingEvent>();
  return (
    <Stack gap="4">
      <Text color="text.muted" fontSize="sm">
        {t("op.mapHelp")}
      </Text>
      <Box
        bg="bg.subtle"
        borderWidth="1px"
        borderColor="border.subtle"
        rounded="xl"
        p={{ base: 3, md: 5 }}
        backgroundImage="radial-gradient({colors.border.subtle} 1px, transparent 1px)"
        backgroundSize="16px 16px"
      >
        <Stack gap="6">
          {groups.map(({ key, icon: Source, palette }, index) => {
            const filtered = ROUTING_EVENTS.filter(
              (e) => groupOf(e) === index && visible.includes(e),
            );
            if (!filtered.length) return null;
            const active = filtered.filter(
              (e) =>
                agents.some((a) => a.hears[e]) ||
                view.traces.some((d) => d.context.event === e),
            );
            const choices = active.length ? active : filtered.slice(0, 1);
            const resourceKey = ["deviceId", "pipelineId", "campaignId"][
              index
            ]!;
            const resources = view.options[resourceKey] ?? [];
            return (
              <Grid
                key={key}
                gap="3"
                templateColumns={{
                  base: "1fr",
                  md: "minmax(0,1fr) minmax(0,2.7fr)",
                }}
                alignItems="center"
              >
                <Box
                  bg="bg.panel"
                  borderWidth="1px"
                  borderColor="border.subtle"
                  p="4"
                  rounded="xl"
                >
                  <Flex align="center" gap="2">
                    <Box
                      p="2"
                      rounded="lg"
                      bg={palette + ".subtle"}
                      color={palette + ".fg"}
                    >
                      <Icon as={Source} boxSize="5" />
                    </Box>
                    <Text fontWeight="semibold">{t("op." + key)}</Text>
                  </Flex>
                  <Text
                    mt="2"
                    fontSize="xs"
                    color="text.muted"
                    overflowWrap="anywhere"
                  >
                    {resources.length
                      ? resources
                          .slice(0, 3)
                          .map((x) => x.name)
                          .join(" · ") +
                        (resources.length > 3
                          ? " +" + (resources.length - 3)
                          : "")
                      : t("op.noSource")}
                  </Text>
                  <Box color="blue.fg" fontSize="xs" mt="2">
                    <Link
                      to={["/devices", "/pipeline", "/email-marketing"][index]!}
                    >
                      {t("op.manage", { name: t("op." + key) })}
                    </Link>
                  </Box>
                </Box>
                <Stack gap="3">
                  {choices.map((e) => {
                    const listeners = agents.filter((a) => a.hears[e]);
                    const n = view.traces.filter(
                      (d) => d.context.event === e,
                    ).length;
                    return (
                      <Grid
                        key={e}
                        gap="2"
                        templateColumns={{
                          base: "1fr",
                          md: "minmax(0,1fr) auto minmax(0,1.15fr)",
                        }}
                        alignItems="center"
                      >
                        <Box
                          as="button"
                          bg="bg.panel"
                          borderWidth="1px"
                          rounded="xl"
                          p="3"
                          textAlign="left"
                          borderColor={
                            selected === e ? "blue.500" : "border.subtle"
                          }
                          cursor="pointer"
                          aria-expanded={selected === e}
                          onClick={() =>
                            setSelected(selected === e ? undefined : e)
                          }
                        >
                          <Text fontWeight="medium" fontSize="sm">
                            {eventName("events." + e)}
                          </Text>
                          <Text fontSize="xs" color="text.muted">
                            {t("op.volume", { n })}
                          </Text>
                        </Box>
                        <Icon
                          as={FiArrowRight}
                          color="text.muted"
                          transform={{ base: "rotate(90deg)", md: "none" }}
                        />
                        <Stack gap="2">
                          {!listeners.length && (
                            <Box
                              borderWidth="1px"
                              borderStyle="dashed"
                              borderColor="border.subtle"
                              rounded="lg"
                              p="3"
                              bg="bg.panel"
                            >
                              <Text color="text.muted" fontSize="sm">
                                {t("op.noListener")}
                              </Text>
                            </Box>
                          )}
                          {listeners.map((a) => {
                            const rules = view.config.rules.filter(
                              (x) => x.agentId === a.id && x.event === e,
                            );
                            return (
                              <Box
                                key={a.id}
                                as="button"
                                onClick={() => edit(a)}
                                cursor="pointer"
                                bg="bg.panel"
                                p="3"
                                rounded="xl"
                                borderWidth="1px"
                                borderColor="border.subtle"
                                textAlign="left"
                                _hover={{ borderColor: "blue.400" }}
                              >
                                <Flex align="center" gap="2">
                                  <AgentAvatar color={a.color} size={28} />
                                  <Box minW="0">
                                    <Text
                                      fontWeight="medium"
                                      fontSize="sm"
                                      overflowWrap="anywhere"
                                    >
                                      {a.name}
                                    </Text>
                                    <Text color="text.muted" fontSize="xs">
                                      {t(
                                        !a.active || a.queuePaused
                                          ? "op.paused"
                                          : a.reach.unassigned
                                            ? "op.free"
                                            : "op.owned",
                                      )}
                                    </Text>
                                  </Box>
                                </Flex>
                                {rules.map((rule, j) => (
                                  <Scope key={j} rule={rule} view={view} />
                                ))}
                              </Box>
                            );
                          })}
                        </Stack>
                        {selected === e && (
                          <Box
                            gridColumn="1/-1"
                            rounded="lg"
                            bg="bg.panel"
                            p="3"
                          >
                            <Text textStyle="label">{t("op.scope")}</Text>
                            {listeners.map((a) => (
                              <Text
                                key={a.id}
                                fontSize="sm"
                                overflowWrap="anywhere"
                              >
                                {a.name} ·{" "}
                                {a.reach.unassigned
                                  ? [
                                      ...a.reach.pipelineIds.map((id) =>
                                        labelFor(view, "pipelineId", id),
                                      ),
                                      ...a.reach.deviceIds.map((id) =>
                                        labelFor(view, "deviceId", id),
                                      ),
                                    ]
                                      .filter(Boolean)
                                      .join(" · ") || t("op.all")
                                  : t("op.owned")}
                              </Text>
                            ))}
                            {listeners.map((a) => {
                              const roles = view.config.rules.filter(
                                (r) => r.agentId === a.id && r.event === e,
                              );
                              const owner =
                                !roles.length ||
                                roles.some((r) => r.role === "owner");
                              const collab = roles.some(
                                (r) => r.role === "collaborator",
                              );
                              const effects = owner
                                ? index === 0
                                  ? (["send_message", "deal_note"] as const)
                                  : index === 1
                                    ? (["move_deal", "deal_note"] as const)
                                    : (["edit_contact", "apply_tag"] as const)
                                : collab && index !== 2
                                  ? (["deal_note"] as const)
                                  : [];
                              return (
                                <Text
                                  key={a.id}
                                  fontSize="xs"
                                  color="text.muted"
                                >
                                  {a.name} ·{" "}
                                  {effects.length
                                    ? effects
                                        .map(
                                          (k) =>
                                            t("kinds." + k + ".label") +
                                            " (" +
                                            t("modes." + a.policy[k]) +
                                            ")",
                                        )
                                        .join(" · ")
                                    : t("op.readOnly")}
                                </Text>
                              );
                            })}
                            <Text fontSize="sm" color="text.muted">
                              {t("op.reviewCount", {
                                n: view.traces.filter(
                                  (d) =>
                                    d.context.event === e && d.reason === "tie",
                                ).length,
                              })}
                            </Text>
                          </Box>
                        )}
                      </Grid>
                    );
                  })}
                </Stack>
              </Grid>
            );
          })}
        </Stack>
      </Box>
    </Stack>
  );
}
function Trace({ d, view }: { d: OperationTrace; view: OperationView }) {
  const { t, i18n } = useTranslation("aiActions"),
    { t: eventName } = useTranslation("webhooks");
  const [open, setOpen] = useState(false);
  const change = useOperationChange();
  const name = (id: string) => labelFor(view, "agentId", id) ?? t("op.removed");
  const date = (value: string) => new Date(value).toLocaleString(i18n.language);
  const related = view.traces.filter(
    (next) =>
      next.causeActionId &&
      d.works.some((w) => w.actions.some((a) => a.id === next.causeActionId)),
  );
  return (
    <Box rounded="lg" borderWidth="1px" borderColor="border.subtle" p="4">
      <Flex
        as="button"
        w="full"
        cursor="pointer"
        textAlign="left"
        align="center"
        justify="space-between"
        wrap="wrap"
        gap="2"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <Box>
          <Text fontWeight="medium">
            {eventName("events." + d.context.event)}
          </Text>
          <Text fontSize="xs" color="text.muted">
            {new Date(d.at).toLocaleString(i18n.language)} · {t("op." + d.mode)}{" "}
            · v{d.revision}
          </Text>
        </Box>
        <Flex align="center" gap="2" wrap="wrap">
          <Badge colorPalette={d.reason === "tie" ? "orange" : "gray"}>
            {t(d.reason === "priority" ? "op.chosen" : "op." + d.reason)}
          </Badge>
          {d.owner && <Text fontSize="sm">{name(d.owner)}</Text>}
          <Icon as={FiArrowRight} transform={open ? "rotate(90deg)" : "none"} />
        </Flex>
      </Flex>
      {open && (
        <Stack mt="4" gap="2" fontSize="sm" overflowWrap="anywhere">
          <Text color="text.muted">
            {t("op.source")} · {t("op." + d.context.source)} ·{" "}
            {t("op." + d.context.author)} · {d.eventId}
          </Text>
          {(
            [
              "deviceId",
              "pipelineId",
              "fromStageId",
              "stageId",
              "campaignId",
              "chatId",
              "dealId",
            ] as const
          ).map((key) =>
            d.context[key] ? (
              <Text key={key}>
                {t("op." + key)} ·{" "}
                {labelFor(view, key, d.context[key]) ?? d.context[key]}
              </Text>
            ) : null,
          )}
          {d.context.chatId && (
            <Link to={"/inbox?chat=" + encodeURIComponent(d.context.chatId)}>
              <Text color="blue.fg">
                {t("op.manage", { name: t("op.chatId") })}
              </Text>
            </Link>
          )}
          {d.context.dealId && d.context.pipelineId && (
            <Link
              to={
                "/pipeline/" +
                encodeURIComponent(d.context.pipelineId) +
                "?deal=" +
                encodeURIComponent(d.context.dealId)
              }
            >
              <Text color="blue.fg">
                {t("op.manage", { name: t("op.dealId") })}
              </Text>
            </Link>
          )}
          {d.causeActionId && (
            <Text>
              {t("op.caused")} ·{" "}
              <Link to={"?tab=operation&action=" + d.causeActionId}>
                {d.causeActionId}
              </Link>
            </Text>
          )}
          {related.map((next) => (
            <Text key={next.eventId}>
              {t("op.followed")} · {eventName("events." + next.context.event)} ·{" "}
              {next.eventId}
            </Text>
          ))}
          {d.mode === "compare" && (
            <Text>
              {t("op.original")} ·{" "}
              {d.previous.map(name).join(", ") || t("op.none")}
            </Text>
          )}
          {d.candidates.map((c) => (
            <Flex key={c.agentId} gap="2" align="center" wrap="wrap">
              <Text>
                {name(c.agentId)} · {t("op." + c.role)} ·{" "}
                {t("op.rank", { n: c.priority })}
              </Text>
              {d.mode === "active" &&
                d.revision === view.config.revision &&
                d.reason === "tie" &&
                c.role === "owner" &&
                d.finalists?.includes(c.agentId) && (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={change.isPending}
                    onClick={() =>
                      change.mutate({
                        action: "resolve",
                        eventId: d.eventId,
                        agentId: c.agentId,
                      })
                    }
                  >
                    {t("op.resolve", { name: name(c.agentId) })}
                  </Button>
                )}
            </Flex>
          ))}
          {d.works.map((w) => (
            <Box
              key={w.id}
              pt="2"
              borderTopWidth="1px"
              borderColor="border.subtle"
            >
              <Text fontWeight="medium">
                {name(w.agentId)} ·{" "}
                {t("agent.queue.statuses." + w.status, {
                  defaultValue: w.status,
                })}{" "}
                · {t(w.confirmed ? "op.confirmed" : "op.unconfirmed")}
              </Text>
              <Text fontSize="xs" color="text.muted">
                {w.id} · {date(w.createdAt)} ·{" "}
                {t("op.attempts", { n: w.attempts })}
                {w.deliveredAt && (
                  <>
                    <br />
                    {w.via === "webhook" ? t("op.receipt") : "MCP"} ·{" "}
                    {date(w.deliveredAt)}
                  </>
                )}
                {w.confirmedAt && (
                  <>
                    <br />
                    work_done · {date(w.confirmedAt)}
                  </>
                )}
              </Text>
              {w.actions.map((a) => (
                <Text key={a.id}>
                  {t("kinds." + a.kind + ".label", { defaultValue: a.kind })} ·{" "}
                  {t("statuses." + a.status, { defaultValue: a.status })} ·{" "}
                  <Link to={"?tab=operation&action=" + a.id}>{a.id}</Link>
                </Text>
              ))}
            </Box>
          ))}
        </Stack>
      )}
    </Box>
  );
}
export function OperationTab() {
  const { t } = useTranslation("aiActions");
  const [pages, setPages] = useState<string[]>([]);
  const [tab, setTab] = useState("map");
  const [edit, setEdit] = useState<Agent | null>(null);
  const agents = useAgentsList({ watchQueue: true });
  const { data: view, isError } = useOperation(
    tab === "history" ? pages[pages.length - 1] : undefined,
  );
  if (!view || !agents.data)
    return (
      <Text>{t(isError || agents.isError ? "op.error" : "op.loading")}</Text>
    );
  const nav = [
    ["map", FiGrid],
    ["history", FiClock],
    ["settings", FiSettings],
  ] as const;
  return (
    <Stack gap="4" data-cy="operation">
      <Flex align="center" gap="3" justify="space-between" wrap="wrap">
        <Flex gap="2" wrap="wrap">
          {nav.map(([key, I]) => (
            <Button
              key={key}
              size="sm"
              variant={tab === key ? "solid" : "outline"}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              <Icon as={I} />
              {t("op." + key)}
            </Button>
          ))}
        </Flex>
        <Badge colorPalette={view.config.mode === "active" ? "green" : "blue"}>
          {t("op." + view.config.mode)} · v{view.config.revision}
        </Badge>
      </Flex>
      {tab === "settings" ? (
        <OperationSettings view={view} />
      ) : tab === "history" ? (
        <Stack>
          <Text color="text.muted" fontSize="sm">
            {t("op.historyHelp")}
          </Text>
          {!view.traces.length && <Text>{t("op.empty")}</Text>}
          {view.traces.map((d) => (
            <Trace key={d.eventId} d={d} view={view} />
          ))}
          <Flex gap="2">
            {pages.length > 0 && (
              <Button
                variant="outline"
                onClick={() => setPages(pages.slice(0, -1))}
              >
                {t("op.back")}
              </Button>
            )}
            {view.next && (
              <Button
                variant="outline"
                onClick={() => setPages([...pages, view.next!])}
              >
                {t("op.more")}
              </Button>
            )}
          </Flex>
        </Stack>
      ) : (
        <MapView agents={agents.data} view={view} edit={setEdit} />
      )}
      {edit && (
        <AgentModal
          initialTab="routing"
          isOpen
          agent={edit}
          onClose={() => setEdit(null)}
        />
      )}
    </Stack>
  );
}
