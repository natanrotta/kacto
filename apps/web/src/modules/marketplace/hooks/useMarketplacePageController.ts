import {
  useLayoutEffect,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useMediaQuery } from "@chakra-ui/react";
import {
  canUseMarketplaceKind,
  MARKETPLACE_KINDS,
  type MarketplaceKind,
  type MarketplaceArea,
} from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { FeatureContext } from "@/core/access/FeatureContext";
import { useAuth } from "@/modules/auth";
import { useMarketplaceModelsQuery } from "@/modules/marketplace/application/queries/useMarketplace";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";

import {
  filterModels,
  type ModelFilters,
  NO_FILTERS,
} from "@/modules/marketplace/utils/filterModels";
import { MODEL_PARAM, TAB_PARAM } from "@/modules/marketplace/utils/modelPath";

import { useDebounce } from "@/shared/hooks/useDebounce";

const leadAreas: Partial<Record<MarketplaceKind, MarketplaceArea>> = {
  kits: "service",
  pipeline: "sales",
  customFields: "postSale",
  tags: "operations",
  emails: "marketing",
  agents: "service",
};

// The API groups the catalogue by type. Alternate modules on the discovery
// page so the first screen is representative, keeping each module in order.
function discoveryOrder(models: MarketplaceModel[]) {
  const groups = MARKETPLACE_KINDS.map((kind) => {
    const items = models.filter((model) => model.kind === kind);
    // Start with different business areas and leave the banner kit for later.
    const first = items.findIndex((model) => model.area === leadAreas[kind]);
    if (first > 0) items.unshift(...items.splice(first, 1));
    return items;
  });
  const result: MarketplaceModel[] = [];
  const rows = Math.max(...groups.map((group) => group.length));
  for (let i = 0; i < rows; i++) {
    for (const group of groups) {
      const model = group[i];
      if (model) result.push(model);
    }
  }
  return result;
}
export function useMarketplacePageController() {
  const { t } = useTranslation("marketplace");
  const [params, setParams] = useSearchParams();
  const opened = params.get(MODEL_PARAM);
  const installed = params.get("view") === "installed";
  const query = useMarketplaceModelsQuery();
  const [{ search: typed, area, shape, intent }, setFilters] =
    useState(NO_FILTERS);
  const settled = useDebounce(typed.trim(), 300);
  const search = typed.trim() ? settled : "";
  const filters = useMemo(
    () => ({ area, shape, intent, search }),
    [area, shape, intent, search],
  );
  const list = useRef<HTMLDivElement>(null);
  const [horizontal, compact] = useMediaQuery(
    ["(max-width: 991px)", "(max-width: 991px) and (max-height: 640px)"],
    {
      ssr: false,
    },
  );
  const features = useContext(FeatureContext);
  const role = useAuth().user?.active?.role ?? "USER";
  const kinds = useMemo(
    () =>
      MARKETPLACE_KINDS.filter((kind) =>
        canUseMarketplaceKind(kind, { features: [...features], role }),
      ),
    [features, role],
  );
  const kind =
    kinds.find((each) => each === params.get(TAB_PARAM)) ?? ("all" as const);
  const catalog = useMemo(
    () => (query.data ?? []).filter((model) => kinds.includes(model.kind)),
    [kinds, query.data],
  );
  const library = useMemo(
    () =>
      catalog
        .filter((model) => model.lastApplied)
        .sort((a, b) =>
          (b.lastApplied?.at ?? "").localeCompare(a.lastApplied?.at ?? ""),
        ),
    [catalog],
  );
  const matching = useMemo(
    () => filterModels(installed ? library : catalog, filters),
    [catalog, library, installed, filters],
  );
  const visible = useMemo(() => {
    if (kind !== "all") return matching.filter((model) => model.kind === kind);
    return installed ? matching : discoveryOrder(matching);
  }, [installed, matching, kind]);
  const modules = (["all", ...kinds] as const).map((value) => ({
    value,
    label: value === "all" ? t("page.all") : t(`kinds.${value}`),
    count:
      value === "all"
        ? matching.length
        : matching.filter((model) => model.kind === value).length,
  }));

  const update = useCallback(
    (changes: Record<string, string | null>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  const open = useCallback(
    (key: string, configure = false) => {
      update({ [MODEL_PARAM]: key, setup: configure ? "1" : null });
    },
    [update],
  );
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [filters, kind, installed]);
  const filterBy = (change: Partial<ModelFilters>) => {
    setFilters((current) => ({ ...current, ...change }));
  };
  const setKind = (value: string) => {
    update({ [TAB_PARAM]: value === "all" ? null : value });
    filterBy({ shape: "all", intent: "all" });
  };
  const switchView = (next: boolean) => {
    update({ view: next ? "installed" : null, [TAB_PARAM]: null });
    filterBy(NO_FILTERS);
  };
  const noInstalls = installed && library.length === 0;
  const title =
    kind !== "all"
      ? t(`kinds.${kind}`)
      : t(installed ? "page.library" : "page.catalog");
  const showBanner = !installed;
  return {
    t,
    params,
    opened,
    installed,
    query,
    typed,
    filters,
    list,
    horizontal,
    compact,
    kind,
    catalog,
    library,
    visible,
    modules,
    update,
    open,
    filterBy,
    setKind,
    switchView,
    noInstalls,
    title,
    showBanner,
  };
}
