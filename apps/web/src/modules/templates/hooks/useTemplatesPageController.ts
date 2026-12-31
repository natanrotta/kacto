import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useAuth } from "@/modules/auth";
import { useCallback, useMemo, useState } from "react";
import { useDisclosure } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";

import { useDebounce } from "@/shared/hooks/useDebounce";
import { DEVICE_CAPABILITIES, useDevicesListQuery } from "@/modules/devices";

import type { AccountTemplate } from "@/modules/templates/domain/entities/Template";

import { type TemplatesLayout } from "@/modules/templates/components/TemplatesTable";
import { useAccountTemplatesQuery } from "@/modules/templates/application/queries/useTemplates";
import { useSyncAccountTemplatesMutation } from "@/modules/templates/application/mutations/useTemplatesMutations";
import {
  ALL,
  filterAccountTemplates,
  metaManagerUrl,
  NO_FILTERS,
  type TemplateStatusFilter,
} from "@/modules/templates/utils/accountTemplates";

import { TEMPLATES_DEVICE_PARAM } from "@/modules/templates/utils/templatesPath";

export function useTemplatesPageController(embedded = false) {
  const { t, i18n } = useTranslation("templates");
  const { t: tc } = useTranslation("common");
  const { t: tOfficial } = useTranslation("official");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const admin = useAuth().user?.active?.role === "ADMIN";
  const devicesQuery = useDevicesListQuery();
  const devices = useMemo(
    () =>
      (devicesQuery.data ?? []).filter(
        ({ type }) => DEVICE_CAPABILITIES[type].hasTemplates,
      ),
    [devicesQuery.data],
  );
  const [localDevice, setLocalDevice] = useState<string | null>(null);
  const requested = embedded ? localDevice : params.get(TEMPLATES_DEVICE_PARAM);
  // A link to a device that is gone, or is not official, shows them all.
  const device = devices.find(({ id }) => id === requested) ?? null;
  const deviceId = device?.id ?? null;

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [status, setStatus] = useState<TemplateStatusFilter>(ALL);
  const [category, setCategory] = useState<string>(ALL);
  const [language, setLanguage] = useState<string>(ALL);
  const filters = {
    ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
    ...(status !== ALL && { status }),
    ...(category !== ALL && { category }),
    ...(language !== ALL && { language }),
  };
  const catalogQuery = useAccountTemplatesQuery(
    deviceId,
    devicesQuery.isSuccess && devices.length > 0,
    filters,
  );
  const catalog = catalogQuery.data;
  const deviceWait = useRetryBlocked(retryDeadline(devicesQuery));
  const catalogWait = useRetryBlocked(retryDeadline(catalogQuery));
  const syncTemplates = useSyncAccountTemplatesMutation();
  const isSyncing =
    catalog?.sync?.status === "PENDING" ||
    (syncTemplates.isPending && syncTemplates.variables === deviceId);
  const startSync = useCallback(
    () => syncTemplates.mutate(deviceId),
    [syncTemplates, deviceId],
  );

  const [layout, setLayout] = useState<TemplatesLayout>("list");
  const rules = useDisclosure();
  const detail = useDisclosure();
  // Kept after the modal closes: it is still on screen while it leaves.
  const [opened, setOpened] = useState<AccountTemplate | null>(null);

  const all = useMemo(() => catalog?.templates ?? [], [catalog]);
  const filtered = useMemo(
    () =>
      filterAccountTemplates(all, {
        ...NO_FILTERS,
        search: debouncedSearch,
        status,
        category,
        language,
      }),
    [all, debouncedSearch, status, category, language],
  );

  const setDevice = useCallback(
    (id: string) =>
      embedded
        ? setLocalDevice(id === ALL ? null : id)
        : setParams(
            (current) => {
              const next = new URLSearchParams(current);
              if (id === ALL) next.delete(TEMPLATES_DEVICE_PARAM);
              else next.set(TEMPLATES_DEVICE_PARAM, id);
              return next;
            },
            { replace: true },
          ),
    [embedded, setParams],
  );
  const clearFilters = useCallback(() => {
    setSearch("");
    setStatus(ALL);
    setCategory(ALL);
    setLanguage(ALL);
    setDevice(ALL);
  }, [setDevice]);

  const { onOpen: openDetail } = detail;
  const handleOpen = useCallback(
    (template: AccountTemplate) => {
      setOpened(template);
      openDetail();
    },
    [openDetail],
  );

  const handleNewTemplate = useCallback(() => {
    // Of the WABA in view, when there is only one.
    const wabas = new Set(all.map(({ wabaId }) => wabaId));
    const wabaId = catalog?.facets
      ? catalog.facets.wabaId
      : !catalog?.nextCursor && !catalog?.truncated && wabas.size === 1
        ? [...wabas][0]!
        : null;
    window.open(metaManagerUrl(wabaId), "_blank", "noopener,noreferrer");
  }, [all, catalog]);

  return {
    t,
    i18n,
    tc,
    filters,
    tOfficial,
    navigate,
    admin,
    devicesQuery,
    devices,
    device,
    deviceId,
    catalogQuery,
    catalog,
    deviceWait,
    catalogWait,
    isSyncing,
    startSync,
    search,
    setSearch,
    status,
    setStatus,
    category,
    setCategory,
    language,
    setLanguage,
    layout,
    setLayout,
    rules,
    detail,
    opened,
    all,
    filtered,
    setDevice,
    clearFilters,
    handleOpen,
    handleNewTemplate,
  };
}
