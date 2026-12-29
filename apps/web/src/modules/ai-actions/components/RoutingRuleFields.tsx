import { OperationChoiceField } from "./OperationChoiceField";
import {
  Box,
  Stack,
  Flex,
  Text,
  Button,
  SimpleGrid,
  Input,
} from "@chakra-ui/react";
import {
  ACCOUNT_EVENT_SOURCES,
  channelsFor,
  ROUTING_EVENTS,
  type RoutingRule,
  type OperationOption,
} from "@kacto/shared-types";
import { SelectField } from "@/design-system/forms/SelectField";
import { SwitchRow } from "@/design-system/forms/SwitchRow";

import { useRuleController } from "@/modules/ai-actions/hooks/useRuleController";
import type { RuleProps } from "@/modules/ai-actions/hooks/useRuleController";

export function Rule(props: RuleProps) {
  const {
    r,
    view,
    agent,
    update,
    remove,
    t,
    eventName,
    features,
    readable,
    patch,
    remember,
  } = useRuleController(props);

  const field = (
    key: keyof RoutingRule,
    list?: readonly string[],
    optional = true,
  ) => {
    const onChange = (v: string) =>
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
      });
    const value = String(r[key] ?? "");
    const label = t("op." + key);
    const placeholder = t(key === "transferFrom" ? "op.noTransfer" : "op.any");
    if (!list)
      return (
        <OperationChoiceField
          field={key as OperationOption}
          value={value}
          label={label}
          placeholder={placeholder}
          options={view.options[key] ?? []}
          onChange={onChange}
          remember={remember}
          pipelineId={
            key === "stageId" || key === "fromStageId"
              ? r.pipelineId
              : undefined
          }
          excludeId={key === "transferFrom" ? agent.id : undefined}
        />
      );
    const items = list.map((value) => ({
      value,
      label: t("op." + value, { defaultValue: value }),
    }));
    return (
      <SelectField
        label={label}
        value={value}
        onChange={onChange}
        options={
          optional ? [{ value: "", label: placeholder }, ...items] : items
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
