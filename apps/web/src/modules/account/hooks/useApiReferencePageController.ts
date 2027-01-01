import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  ACCOUNT_EVENT_KINDS,
  WEBHOOK_EVENT_TYPES,
  accountEventKind,
  SAMPLE_BATCH_COMPLETED,
} from "@kacto/shared-types";

import { useMcpReferenceQuery } from "@/modules/account/application/queries/useMcpReference";
import { resolveApiEndpoints } from "@/modules/account/utils/apiUrl";
import { MCP_GROUPS, mcpGroupOf } from "@/modules/account/utils/mcpReference";
import {
  REST_ENDPOINTS,
  REST_GROUPS,
} from "@/modules/account/utils/publicApiReference";

const SURFACES = ["rest", "mcp", "events"] as const;

export type Surface = (typeof SURFACES)[number];

const matches = (query: string, ...fields: string[]): boolean =>
  !query || fields.some((field) => field.toLowerCase().includes(query));
export function useApiReferencePageController() {
  const { t } = useTranslation("settings");
  const { t: tw } = useTranslation("webhooks");
  const [params, setParams] = useSearchParams();
  const surface: Surface =
    SURFACES.find((value) => value === params.get("surface")) ?? "rest";
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const baseUrl = useMemo(() => resolveApiEndpoints().rest, []);
  const mcpQuery = useMcpReferenceQuery(surface === "mcp");

  const setSurface = (next: Surface) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "rest") updated.delete("surface");
        else updated.set("surface", next);
        return updated;
      },
      { replace: true },
    );

  const restGroups = useMemo(
    () =>
      REST_GROUPS.map((group) => ({
        group,
        endpoints: REST_ENDPOINTS.filter(
          (endpoint) =>
            endpoint.group === group &&
            matches(
              query,
              endpoint.path,
              endpoint.name,
              endpoint.method,
              endpoint.description,
            ),
        ),
      })).filter(({ endpoints }) => endpoints.length > 0),
    [query],
  );

  const mcpGroups = useMemo(() => {
    const tools = (mcpQuery.data?.tools ?? []).filter((tool) =>
      matches(query, tool.name, tool.title, tool.description),
    );
    return MCP_GROUPS.map((group) => ({
      group,
      tools: tools.filter((tool) => mcpGroupOf(tool.name) === group),
    })).filter(({ tools: inGroup }) => inGroup.length > 0);
  }, [mcpQuery.data, query]);

  const prompts = useMemo(
    () =>
      (mcpQuery.data?.prompts ?? []).filter((prompt) =>
        matches(query, prompt.name, prompt.title, prompt.description),
      ),
    [mcpQuery.data, query],
  );

  const eventGroups = useMemo(
    () =>
      ACCOUNT_EVENT_KINDS.map((kind) => ({
        kind,
        events: WEBHOOK_EVENT_TYPES.filter(
          (type) =>
            accountEventKind(type) === kind &&
            matches(query, type, tw(`events.${type}`)),
        ),
      })).filter(({ events }) => events.length > 0),
    [query, tw],
  );
  const showsBatch = matches(
    query,
    SAMPLE_BATCH_COMPLETED.type,
    tw("events.batch.completed"),
  );

  const mcpCount = mcpQuery.data?.tools.length;
  const isEmpty =
    surface === "rest"
      ? restGroups.length === 0
      : surface === "events"
        ? eventGroups.length === 0 && !showsBatch
        : mcpQuery.isSuccess && mcpGroups.length === 0 && prompts.length === 0;
  return {
    t,
    tw,
    surface,
    search,
    setSearch,
    baseUrl,
    mcpQuery,
    setSurface,
    restGroups,
    mcpGroups,
    prompts,
    eventGroups,
    showsBatch,
    mcpCount,
    isEmpty,
  };
}
