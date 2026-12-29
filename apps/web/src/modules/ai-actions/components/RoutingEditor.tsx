import { Box, Stack, Flex, Text, Button, SimpleGrid } from "@chakra-ui/react";
import {
  ROUTING_EVENTS,
  type OperationView,
  type OperationConfig,
} from "@pingo/shared-types";
import { SelectField } from "@/design-system/forms/SelectField";

import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";

import { useRoutingEditorController } from "@/modules/ai-actions/hooks/useRoutingEditorController";
import { useEditorController } from "@/modules/ai-actions/hooks/useEditorController";
import { OperationChoiceField } from "./OperationChoiceField";
import { Rule } from "./RoutingRuleFields";

export function RoutingEditor(props: { agent?: Agent }) {
  const { agent, data, isError, t } = useRoutingEditorController(props);

  return data ? (
    <Editor view={data} key={agent?.id} agent={agent} />
  ) : (
    <Text>{t(isError ? "op.error" : "op.loading")}</Text>
  );
}
function Editor(props: { agent?: Agent; view: OperationView }) {
  const {
    agent,
    view,
    remember,
    t,
    draft,
    setDraft,
    token,
    setToken,
    config,
    preview,
    setPreview,
    target,
    setTarget,
    change,
    edit,
    done,
    eventName,
    activeEvents,
    routed,
    stale,
    items,
    byId,
  } = useEditorController(props);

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
              remember={remember}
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
            <OperationChoiceField
              field="tokens"
              remember={remember}
              label={t("op.token")}
              placeholder={t("op.none")}
              value={(token === undefined ? view.managerTokenId : token) ?? ""}
              options={view.options.tokens ?? []}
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
