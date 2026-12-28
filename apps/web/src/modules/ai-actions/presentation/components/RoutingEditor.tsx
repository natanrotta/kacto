import { useContext, useState } from "react";
import {
  Box,
  Stack,
  Flex,
  Text,
  Button,
  SimpleGrid,
  Input,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  ACCOUNT_EVENT_SOURCES,
  channelsFor,
  ROUTING_EVENTS,
  readableEventTypes,
  type OperationView,
  type OperationConfig,
  type RoutingRule,
  type OperationPreview,
} from "@pingo/shared-types";
import { FeatureContext } from "@/core/access/FeatureContext";
import { SelectField } from "@/shared/components/forms/SelectField";
import { SwitchRow } from "@/shared/components/forms/SwitchRow";
import {
  useOperation,
  useOperationChange,
} from "../../application/query/useOperation";
import type { Agent } from "../../domain/entities/Agent";
import { useNotify } from "@/shared/hooks/useNotify";
interface RuleProps {
  rule: RoutingRule;
  view: OperationView;
  agent: Agent;
  update: (next: RoutingRule) => void;
  remove: () => void;
}
function Rule({ rule: r, view, agent, update, remove }: RuleProps) {
  const { t } = useTranslation("aiActions"),
    { t: eventName } = useTranslation("webhooks");
  const features = useContext(FeatureContext);
  const readable = readableEventTypes(features, true);
  const patch = (fields: Partial<RoutingRule>) => update({ ...r, ...fields });
  const field = (
    key: keyof RoutingRule,
    list?: readonly string[],
    optional = true,
  ) => {
    const items = list
      ? list.map((value) => ({
          value,
          label: t("op." + value, { defaultValue: value }),
        }))
      : (view.options[key] ?? [])
          .filter(
            (o) =>
              !(key === "transferFrom" && o.id === agent.id) &&
              (!o.pipelineId || !r.pipelineId || o.pipelineId === r.pipelineId),
          )
          .map((o) => ({ value: o.id, label: o.name }));
    return (
      <SelectField
        label={t("op." + key)}
        options={
          optional
            ? [
                {
                  value: "",
                  label: t(key === "transferFrom" ? "op.noTransfer" : "op.any"),
                },
                ...items,
              ]
            : items
        }
        value={String(r[key] ?? "")}
        onChange={(v) =>
          patch({
            [key]: v || undefined,
            ...(key === "pipelineId"
              ? {
                  stageId: undefined,
                  fromStageId: undefined,
                  transferFrom: undefined,
                  transferChat: undefined,
                }
              : {}),
            ...(key === "stageId" || key === "transferFrom"
              ? { transferChat: undefined }
              : {}),
            ...((key === "stageId" && !v) || (key === "role" && v !== "owner")
              ? { transferFrom: undefined, transferChat: undefined }
              : {}),
            ...(key === "author" ? { authorAgentId: undefined } : {}),
          })
        }
      />
    );
  };
  const mail = r.event.startsWith("email."),
    chat = r.event.startsWith("chat."),
    move = r.event === "deal.stage_moved";
  return (
    <Stack
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="lg"
      gap="3"
      p="4"
    >
      <Flex align="center" justify="space-between">
        <Text fontWeight="medium">{eventName("events." + r.event)}</Text>
        <Button variant="ghost" size="xs" onClick={remove}>
          {t("op.remove")}
        </Button>
      </Flex>
      <SimpleGrid columns={{ base: 1, md: 2 }} gap="3">
        <SelectField
          label={t("op.event")}
          value={r.event}
          options={ROUTING_EVENTS.filter((e) => readable.includes(e)).map(
            (value) => ({ value, label: eventName("events." + value) }),
          )}
          onChange={(event) =>
            update({
              event: event as RoutingRule["event"],
              role: r.role,
              priority: r.priority,
              agentId: r.agentId,
            })
          }
        />
        {field("role", ["owner", "collaborator", "observer"], false)}
        {chat && field("deviceId")}
        {chat && field("channel", channelsFor(features))}
        {mail && field("campaignId")}
        {!chat && !mail && field("pipelineId")}
        {r.event === "lead.received" && field("webhookId")}
        {move && field("fromStageId")}
        {(move || r.event === "deal.created" || r.event === "deal.reopened") &&
          field("stageId")}
        {field("source", ACCOUNT_EVENT_SOURCES)}
        {field("author", ["user", "agent", "contact", "system"])}
        {r.author === "agent" && field("authorAgentId")}
        <Box as="label" fontSize="sm">
          {t("op.priority")}
          <Input
            mt="1"
            type="number"
            min={0}
            max={100}
            value={r.priority}
            onChange={(e) =>
              patch({
                priority: Math.max(
                  0,
                  Math.min(100, Math.floor(Number(e.target.value))),
                ),
              })
            }
          />
        </Box>
        {move && r.role === "owner" && r.stageId && field("transferFrom")}
      </SimpleGrid>
      {r.transferFrom && (
        <SwitchRow
          label={t("op.transferChat")}
          checked={!!r.transferChat}
          onChange={(v) => patch({ transferChat: v })}
        />
      )}
      {!agent.hears[r.event] && (
        <Text fontSize="sm" color="text.muted">
          {t("op.disabled")}
        </Text>
      )}
    </Stack>
  );
}
export function RoutingEditor({ agent }: { agent?: Agent }) {
  const { data, isError } = useOperation();
  const { t } = useTranslation("aiActions");
  return data ? (
    <Editor view={data} key={agent?.id} agent={agent} />
  ) : (
    <Text>{t(isError ? "op.error" : "op.loading")}</Text>
  );
}
function Editor({ agent, view }: { agent?: Agent; view: OperationView }) {
  const { t } = useTranslation("aiActions"),
    { showSuccess } = useNotify();
  const [draft, setDraft] = useState<OperationConfig | null>(null),
    [token, setToken] = useState<string | null | undefined>();
  const config = draft ?? view.config;
  const [preview, setPreview] = useState<OperationPreview>();
  const [target, setTarget] = useState("");
  const change = useOperationChange();
  const edit = (rules: RoutingRule[]) => {
    setDraft({ ...config, rules });
    setPreview(undefined);
  };
  const done = () => {
    setDraft(null);
    setToken(undefined);
    setPreview(undefined);
    setTarget("");
    showSuccess(t("op.saved"));
  };
  const { t: eventName } = useTranslation("webhooks");
  const activeEvents = agent
    ? Object.entries(agent.hears)
        .filter(([, enabled]) => enabled)
        .map(([event]) => event)
    : [];
  const routed = new Set<string>(ROUTING_EVENTS);
  const stale = config.revision !== view.config.revision;
  const items = config.rules
    .map((rule, index) => ({ rule, index }))
    .filter((x) => x.rule.agentId === agent?.id);
  const byId = (id: string | null) =>
    view.options.agentId?.find((a) => a.id === id)?.name ?? t("op.none");
  return (
    <Stack gap="4">
      <Stack gap="1" bg="bg.subtle" rounded="lg" p="3">
        <Text fontWeight="medium">
          {t("op.effective")} · {t("op." + view.config.mode)} ·{" "}
          {t("op.version", { v: view.config.revision })}
        </Text>
        <Text fontSize="sm">{t("op." + view.config.mode + "Hint")}</Text>
        {agent &&
          [true, false].map((acts) => {
            const events = activeEvents.filter((e) => routed.has(e) === acts);
            return (
              <Box as="details" key={String(acts)} fontSize="sm">
                <summary>
                  {t(acts ? "op.acts" : "op.informs")} ({events.length})
                </summary>
                <Text color="text.muted">
                  {events
                    .map((e) => eventName("events." + e, { defaultValue: e }))
                    .join(" · ") || t("op.none")}
                </Text>
              </Box>
            );
          })}
      </Stack>
      <Text fontSize="sm" color="text.muted">
        {t(agent ? "op.help" : "op.modeHelp")}
      </Text>
      {agent ? (
        <>
          {items.map(({ rule, index }) => (
            <Rule
              key={index}
              rule={rule}
              view={view}
              agent={agent}
              update={(next) =>
                edit(config.rules.map((r, j) => (j === index ? next : r)))
              }
              remove={() => edit(config.rules.filter((_, j) => index !== j))}
            />
          ))}
          <Button
            alignSelf="flex-start"
            size="sm"
            variant="outline"
            onClick={() =>
              edit([
                ...config.rules,
                {
                  agentId: agent.id,
                  role: "owner",
                  event:
                    ROUTING_EVENTS.find((e) => agent.hears[e]) ??
                    "chat.message_received",
                  priority: 10,
                },
              ])
            }
          >
            {t("op.add")}
          </Button>
        </>
      ) : (
        <>
          <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
            <SelectField
              label={t("op.mode")}
              value={config.mode}
              options={["compare", "active"].map((value) => ({
                value,
                label: t("op." + value),
              }))}
              onChange={(mode) => {
                setDraft({ ...config, mode: mode as OperationConfig["mode"] });
                setPreview(undefined);
              }}
            />
            <SelectField
              label={t("op.token")}
              value={(token === undefined ? view.managerTokenId : token) ?? ""}
              options={[
                { value: "", label: t("op.none") },
                ...(view.options.tokens ?? []).map((o) => ({
                  label: o.name,
                  value: o.id,
                })),
              ]}
              onChange={(v) => {
                setToken(v || null);
                setDraft(config);
                setPreview(undefined);
              }}
            />
          </SimpleGrid>
          <Text fontSize="sm" color="text.muted">
            {t("op.tokenHelp")}
          </Text>
        </>
      )}
      {preview && (
        <Box p="3" borderWidth="1px" rounded="lg" role="status">
          <Text fontWeight="medium">
            {!preview.sample.length
              ? t("op.noSample")
              : t("op.result", {
                  n: preview.sample.length,
                  changed: preview.sample.filter((x) => x.changed).length,
                })}
          </Text>
          {preview.overlaps
            ?.filter((o) => !agent || o.a === agent.id || o.b === agent.id)
            .map((o, index) => (
              <Box key={index} py="2" borderBottomWidth="1px" fontSize="sm">
                <Text fontWeight="medium">
                  {eventName("events." + o.event)} · {byId(o.a)} / {byId(o.b)}
                </Text>
                <Text>
                  {Object.entries(o.filters)
                    .map(
                      ([key, id]) =>
                        t("op." + key) +
                        " · " +
                        (view.options[key]?.find((item) => item.id === id)
                          ?.name ??
                          t("op." + id, { defaultValue: String(id) })),
                    )
                    .join(" · ") || t("op.any")}
                </Text>
                <Text>
                  {o.winner
                    ? t("op.between") + " · " + byId(o.winner)
                    : t("op.tie")}
                </Text>
              </Box>
            ))}
          {preview.warnings.map((x) => (
            <Text key={x.index} fontSize="sm">
              {byId(config.rules[x.index]?.agentId ?? null)} ·{" "}
              {t("op." + x.reason)}
            </Text>
          ))}
          {preview.sample
            .filter((x) => x.changed)
            .slice(0, 5)
            .map((x) => (
              <Text key={x.eventId} fontSize="sm">
                {x.previous.map(byId).join(", ") || byId(x.before)} →{" "}
                {byId(x.after)} ·{" "}
                {t(x.reason === "priority" ? "op.chosen" : "op." + x.reason)}
              </Text>
            ))}
        </Box>
      )}
      {stale && <Text role="alert">{t("op.stale")}</Text>}
      <Flex gap="2" wrap="wrap">
        <Button
          size="sm"
          variant="outline"
          disabled={stale || change.isPending}
          onClick={() =>
            change.mutate(
              { action: "simulate", config },
              {
                onSuccess: (data) => {
                  if ("sample" in data) setPreview(data);
                },
              },
            )
          }
        >
          {t("op.preview")}
        </Button>
        {draft && (
          <>
            <Button
              size="sm"
              colorPalette="blue"
              disabled={stale || !preview || change.isPending}
              onClick={() =>
                change.mutate(
                  { action: "apply", config, managerTokenId: token },
                  { onSuccess: done },
                )
              }
            >
              {t("op.apply")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setPreview(undefined);
                setToken(undefined);
              }}
            >
              {t("op.discard")}
            </Button>
          </>
        )}
      </Flex>
      {!agent && view.versions.length > 1 && (
        <Flex align="end" gap="2" wrap="wrap">
          <Box flex="1" minW="40">
            <SelectField
              label={t("op.rollback")}
              value={target}
              placeholder={t("op.select")}
              options={view.versions.slice(1).map((v) => ({
                label: t("op.version", { v }),
                value: String(v),
              }))}
              onChange={setTarget}
            />
          </Box>
          <Button
            variant="outline"
            disabled={!target || !!draft || change.isPending}
            onClick={() =>
              change.mutate(
                {
                  action: "rollback",
                  revision: config.revision,
                  target: Number(target),
                },
                { onSuccess: done },
              )
            }
          >
            {t("op.restore")}
          </Button>
        </Flex>
      )}
    </Stack>
  );
}
