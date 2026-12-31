import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";

import { useMemo } from "react";
import { Box, Button, Flex, Icon, Text } from "@chakra-ui/react";

import {
  PICKER_SEARCH_MAX_LENGTH,
  ACCOUNT_TEMPLATES_LIMIT,
} from "@kacto/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiCircleDot,
  FiFileText,
  FiGrid,
  FiHelpCircle,
  FiLanguages,
  FiList,
  FiPlus,
  FiSearch,
  FiShapes,
  FiSmartphone,
} from "@/design-system/foundations/icons";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import { Notice } from "@/design-system/feedback/Notice";
import { Panel } from "@/design-system/layout/Panel";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";

import { accountErrorText } from "@/modules/official";

import { TemplateDetailModal } from "@/modules/templates/components/TemplateDetailModal";
import { TemplateRulesDrawer } from "@/modules/templates/components/TemplateRulesDrawer";
import { TemplateSyncLine } from "@/modules/templates/components/TemplateSyncLine";
import { TemplatesTable } from "@/modules/templates/components/TemplatesTable";

import {
  ALL,
  languagesOf,
  STATUS_TONES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_STATUS_FILTERS,
} from "@/modules/templates/utils/accountTemplates";
import { languageName } from "@/modules/templates/utils/languageName";

import { useTemplatesPageController } from "@/modules/templates/hooks/useTemplatesPageController";

/**
 * Modelos: the templates of every official device of the account, imported
 * from Meta on request and when Meta says that one changed. Filtered by
 * device (in the URL, because other screens link to it), status, category and
 * language, searched by name and text, in one list or by category. A row opens
 * the template with its preview; "Novo modelo" opens Meta's manager, where
 * templates are made.
 */
export function TemplatesPage({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const {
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
  } = useTemplatesPageController(embedded);
  const phase = useLoadingPhase(
    devicesQuery.isLoading || (devices.length > 0 && catalogQuery.isPending),
    "templates",
  );

  const deviceOptions = useMemo(
    () => [
      { value: ALL, label: t("filter.allDevices") },
      ...devices.map(({ id, name, type }) => ({
        value: id,
        label: name,
        icon: <DeviceTypeIcon type={type} />,
      })),
    ],
    [devices, t],
  );
  const statusOptions = useMemo(
    () =>
      TEMPLATE_STATUS_FILTERS.map((value) => ({
        value,
        label: t(`filter.status.${value}`),
        tone: value === ALL ? undefined : STATUS_TONES[value],
      })),
    [t],
  );
  const categoryOptions = useMemo(
    () => [
      { value: ALL, label: t("filter.allCategories") },
      ...TEMPLATE_CATEGORIES.map((value) => ({
        value,
        label: t("filter.withCount", {
          label: t(`category.${value}`),
          count:
            catalog?.facets?.[
              value.toLowerCase() as "marketing" | "utility" | "authentication"
            ] ?? all.filter((template) => template.category === value).length,
        }),
      })),
    ],
    [all, catalog, t],
  );
  const languageOptions = useMemo(
    () => [
      { value: ALL, label: t("filter.allLanguages") },
      ...(catalog?.facets?.languages ?? languagesOf(all)).map((value) => ({
        value,
        label: `${languageName(value, i18n.language)} (${value})`,
      })),
    ],
    [all, catalog, i18n.language, t],
  );
  const layoutOptions = useMemo(
    () => [
      { value: "list" as const, label: t("layout.list"), icon: <FiList /> },
      {
        value: "category" as const,
        label: t("layout.category"),
        icon: <FiGrid />,
      },
    ],
    [t],
  );

  // The newest copy, after an import or a webhook changed it.
  const shown = opened
    ? (all.find(({ id }) => id === opened.id) ?? opened)
    : null;
  const namesById = useMemo(
    () => new Map(devices.map(({ id, name }) => [id, name])),
    [devices],
  );
  const testDeviceId = shown
    ? deviceId && shown.deviceIds.includes(deviceId)
      ? deviceId
      : (shown.deviceIds.find((id) => namesById.has(id)) ?? null)
    : null;

  const renderBody = () => {
    if (phase !== "ready") return <TableSkeleton phase={phase} columns={5} />;
    if (!catalog) {
      return (
        <Box p="4">
          {" "}
          <RetryNotice
            title={t("error.title")}
            description={t("error.description")}
            retryLabel={tc("actions.retry")}
            disabled={catalogWait || catalogQuery.isFetching}
            onRetry={() => void catalogQuery.refetch()}
          />
        </Box>
      );
    }
    if (all.length === 0 && !Object.keys(filters).length) {
      return (
        <EmptyState
          icon={FiFileText}
          title={t("empty.title")}
          description={t(isSyncing ? "empty.syncing" : "empty.description")}
          actionLabel={!admin || isSyncing ? undefined : t("sync.action")}
          onAction={startSync}
        />
      );
    }
    return (
      <TemplatesTable
        templates={catalogQuery.isPlaceholderData ? all : filtered}
        layout={layout}
        onOpen={handleOpen}
        empty={
          <EmptyState
            icon={FiSearch}
            title={t("noResults.title")}
            description={t("noResults.description")}
            actionLabel={t("noResults.clear")}
            onAction={clearFilters}
            size="sm"
          />
        }
      />
    );
  };

  const renderContent = () => {
    if (phase !== "ready" && !devices.length)
      return <TableSkeleton phase={phase} columns={5} />;
    if (devices.length === 0) {
      // Not "you have no official device": only the list failed.
      return devicesQuery.isError ? (
        <Box p="4">
          {" "}
          <RetryNotice
            title={t("error.title")}
            description={t("error.description")}
            retryLabel={tc("actions.retry")}
            disabled={deviceWait || devicesQuery.isFetching}
            onRetry={() => void devicesQuery.refetch()}
          />
        </Box>
      ) : (
        <EmptyState
          icon={FiFileText}
          title={t("noDevice.title")}
          description={t("noDevice.description")}
          actionLabel={t("noDevice.action")}
          onAction={() => navigate(ROUTE_PATHS.devices)}
        />
      );
    }
    const failedSync = catalog?.sync?.status === "FAILED" && !isSyncing;
    return (
      <>
        <PanelToolbar
          maxLength={PICKER_SEARCH_MAX_LENGTH}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("searchPlaceholder")}
          searchLabel={t("searchLabel")}
          layout={
            <SegmentedControl
              ariaLabel={t("layout.label")}
              value={layout}
              onChange={setLayout}
              options={layoutOptions}
            />
          }
        >
          <FilterMenu
            label={t("filter.device")}
            icon={FiSmartphone}
            value={deviceId ?? ALL}
            allValue={ALL}
            options={deviceOptions}
            onChange={setDevice}
            dataCy="templates-device-filter"
          />
          <FilterMenu
            label={t("filter.statusLabel")}
            icon={FiCircleDot}
            value={status}
            allValue={ALL}
            options={statusOptions}
            onChange={setStatus}
            dataCy="templates-status-filter"
          />
          <FilterMenu
            label={t("filter.category")}
            icon={FiShapes}
            value={category}
            allValue={ALL}
            options={categoryOptions}
            onChange={setCategory}
            dataCy="templates-category-filter"
          />
          <FilterMenu
            label={t("filter.language")}
            icon={FiLanguages}
            value={language}
            allValue={ALL}
            options={languageOptions}
            onChange={setLanguage}
            dataCy="templates-language-filter"
          />
        </PanelToolbar>
        <Flex
          align="center"
          gap="2"
          wrap="wrap"
          px="4"
          py="2"
          borderBottomWidth="1px"
          borderColor="border.subtle"
          fontSize="xs"
          color="text.muted"
        >
          <DeviceTypeIcon type="WHATSAPP_OFFICIAL" boxSize={5} />
          <Text as="h3" textStyle="label" color="text.primary" truncate>
            {device?.name ?? t("filter.allDevices")}
          </Text>
          <TemplateSyncLine
            sync={catalog?.sync ?? null}
            isSyncing={isSyncing}
            onSync={admin && all.length ? startSync : undefined}
          />
        </Flex>
        {failedSync && (
          <Box px="4" pt="3">
            <Notice tone="error" title={t("sync.failed")}>
              {accountErrorText(
                catalog?.sync?.errorReason ?? null,
                tOfficial,
              ) ?? t("sync.failedDescription")}
            </Notice>
          </Box>
        )}
        {catalog?.truncated && (
          <Box px="4" pt="3">
            <Notice
              tone="info"
              title={t("truncated.title", {
                limit: ACCOUNT_TEMPLATES_LIMIT.toLocaleString(i18n.language),
              })}
            >
              {t("truncated.description")}
            </Notice>
          </Box>
        )}
        {phase === "ready" && catalogQuery.hasNextPage && (
          <Box px="4" pt="3">
            <Button
              size="sm"
              variant="outline"
              disabled={catalogWait || catalogQuery.isFetching}
              onClick={() => void catalogQuery.fetchNextPage()}
            >
              {catalogQuery.isFetchNextPageError
                ? tc("actions.retry")
                : tc("searchSelect.loadMore")}
            </Button>
          </Box>
        )}
        {renderBody()}
      </>
    );
  };

  return (
    <>
      <SettingsHeader section="templates">
        <Button
          variant="outline"
          size="sm"
          onClick={rules.onOpen}
          aria-label={t("rules.title")}
          aria-expanded={rules.open}
        >
          <Icon boxSize={3.5} aria-hidden>
            <FiHelpCircle />
          </Icon>
          {t("rules.open")}
        </Button>
        <Button size="sm" onClick={handleNewTemplate}>
          <Icon boxSize={3.5} aria-hidden>
            <FiPlus />
          </Icon>
          {t("newTemplate")}
        </Button>
      </SettingsHeader>
      <Panel {...refreshFeedback(catalogQuery.isPlaceholderData)}>
        {renderContent()}
      </Panel>

      <TemplateRulesDrawer isOpen={rules.open} onClose={rules.onClose} />
      {shown ? (
        <TemplateDetailModal
          key={shown.id}
          template={shown}
          isOpen={detail.open}
          onClose={detail.onClose}
          deviceId={testDeviceId}
          deviceNames={shown.deviceIds.flatMap((id) => namesById.get(id) ?? [])}
        />
      ) : null}
    </>
  );
}
