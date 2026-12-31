import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { TRASH_RENAME_LIMIT, type TrashEntity } from "@kacto/shared-types";
import {
  Box,
  Button,
  Flex,
  Input,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { PageTabs } from "@/design-system/navigation/PageTabs";
import { Checkbox } from "@/design-system/primitives/checkbox";
import { AppModal } from "@/design-system/overlays/AppModal";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Notice } from "@/design-system/feedback/Notice";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { FiTrash2 } from "@/design-system/foundations/icons";
import { formatDateTime } from "@/shared/utils/date/date";
import {
  useTrashController,
  type TrashProps,
} from "../hooks/useTrashController";

export function TrashPanel(props: TrashProps) {
  const {
    t,
    tabs,
    entity,
    change,
    list,
    rows,
    selection,
    choose,
    preview,
    checked,
    toggle,
    confirm,
    restore,
    name,
    rename,
  } = useTrashController(props);
  const phase = useLoadingPhase(list.isPending, "trash");
  const canRename = (kind: TrashEntity) => !!TRASH_RENAME_LIMIT[kind];
  return (
    <Stack gap={4} minW={0}>
      <SettingsHeader section="trash" />
      <PageTabs
        items={tabs}
        value={entity}
        onChange={change}
        ariaLabel={t("trash.entities")}
      />
      {phase !== "ready" ? (
        <DelayedSkeleton phase={phase}>
          <Stack gap="3">
            <Skeleton h="12" />
            <Skeleton h="12" />
            <Skeleton h="12" />
          </Stack>
        </DelayedSkeleton>
      ) : list.isError ? (
        <RetryNotice
          title={t("trash.error")}
          description={t("trash.refresh")}
          retryLabel={t("trash.retry")}
          onRetry={() => void list.refetch()}
        />
      ) : !rows.length ? (
        <EmptyState title={t("trash.empty")} icon={FiTrash2} size="md" />
      ) : (
        <Stack gap={0}>
          {rows.map((item) => {
            const conflict =
              item.conflict &&
              !(item.conflict === "duplicate" && canRename(item.entity));
            return (
              <Flex
                key={item.generation + item.id}
                align="center"
                gap={3}
                py={3}
                borderBottomWidth="1px"
                borderColor="border.subtle"
                wrap="wrap"
              >
                <Box minW={0} flex="1" overflowWrap="anywhere">
                  <Text fontWeight="medium" fontSize="sm">
                    {item.label}
                  </Text>
                  <Text color="text.muted" fontSize="xs">
                    {t("trash.expires", {
                      date: formatDateTime(item.expiresAt),
                    })}
                  </Text>
                  {item.entity === "member" && (
                    <Text fontSize="xs" color="text.muted">
                      {t("trash.newInvite")}
                    </Text>
                  )}
                  {item.conflict && (
                    <Text fontSize="xs" color="status.warning.fg">
                      {t("trash." + item.conflict)}
                    </Text>
                  )}
                </Box>
                {item.entity === "member" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={props.openTeam}
                    aria-label={t("trash.openTeamFor", { name: item.label })}
                  >
                    {t("trash.openTeam")}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!conflict}
                    aria-label={t("trash.confirm", { name: item.label })}
                    onClick={() => choose(item)}
                  >
                    {t("trash.restore")}
                  </Button>
                )}
              </Flex>
            );
          })}
          {list.hasNextPage && (
            <Button
              variant="ghost"
              onClick={() => void list.fetchNextPage()}
              loading={list.isFetchingNextPage}
            >
              {t("trash.more")}
            </Button>
          )}
        </Stack>
      )}
      {selection && (
        <AppModal
          isOpen
          onClose={() => choose(null)}
          title={t("trash.confirm", { name: selection.label })}
          description={t("trash.preview")}
          primaryActionLabel={t("trash.restore")}
          onPrimaryAction={confirm}
          isPrimaryLoading={restore.isPending}
          isPrimaryDisabled={
            !preview.isSuccess ||
            preview.isFetching ||
            restore.isError ||
            (!!selection.conflict && !name.trim())
          }
        >
          <Stack gap={3}>
            {selection.conflict === "duplicate" && (
              <Input
                value={name}
                maxLength={TRASH_RENAME_LIMIT[selection.entity]}
                aria-label={t("trash.rename")}
                placeholder={t("trash.rename")}
                onChange={(e) => rename(e.target.value)}
              />
            )}
            {preview.isPending ? (
              <Skeleton h={10} />
            ) : preview.isError || restore.isError ? (
              <Notice tone="error">{t("trash.refresh")}</Notice>
            ) : (
              preview.data.map((item) => (
                <Checkbox
                  key={item.entity + item.id}
                  checked={checked(item)}
                  disabled={!!item.conflict || restore.isPending}
                  onCheckedChange={() => toggle(item)}
                  colorPalette="brand"
                >
                  <Text overflowWrap="anywhere">
                    {t("trash." + item.entity)} · {item.label}
                    {item.conflict && " · " + t("trash." + item.conflict)}
                  </Text>
                </Checkbox>
              ))
            )}
          </Stack>
        </AppModal>
      )}
    </Stack>
  );
}
