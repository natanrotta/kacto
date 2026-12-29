import { Box, Button, Skeleton, Stack, Text } from "@chakra-ui/react";
import {
  INSTAGRAM_TEXT_MAX_BYTES,
  OFFICIAL_TEXT_MAX,
} from "@kacto/shared-types";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import { useAccountScheduledPanelController } from "@/modules/conversations/hooks/useAccountScheduledPanelController";
import { ScheduledMessageRow } from "./ScheduledMessageRow";
import { ScheduleMessageModal } from "./ScheduleMessageModal";

export function AccountScheduledPanel({
  onOpen,
}: {
  onOpen?: (chatId: string) => void;
}) {
  const {
    t,
    query,
    items,
    editing,
    setEditing,
    canceling,
    setCanceling,
    cancel,
    confirm,
  } = useAccountScheduledPanelController();
  return (
    <>
      <SettingsHeader section="scheduled-messages" />
      <Stack gap="3">
        {query.isPending ? (
          <Skeleton h="20" />
        ) : query.isError && !query.data ? (
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common:actions.retry")}
          </Button>
        ) : !items.length ? (
          <Text color="text.muted" textAlign="center" py="6">
            {t("tools.none")}
          </Text>
        ) : null}
        {items.map((item) => {
          const title = item.chatName || t("unknownContact");
          return (
            <Box
              key={item.id}
              borderWidth="1px"
              borderColor="border.subtle"
              borderRadius="lg"
              bg="bg.surface"
              px="4"
              py="3"
            >
              {onOpen ? (
                <Button
                  variant="plain"
                  size="sm"
                  p={0}
                  maxW="full"
                  onClick={() => onOpen(item.chatId)}
                >
                  <Text truncate>{title}</Text>
                </Button>
              ) : (
                <Text fontWeight="semibold" truncate>
                  {title}
                </Text>
              )}
              <Text color="text.muted" fontSize="xs" truncate>
                {item.deviceName} · {t("common:deviceType." + item.channel)}
              </Text>
              <Box as="ul" listStyleType="none">
                <ScheduledMessageRow
                  message={item}
                  isDisabled={false}
                  onEdit={() => setEditing(item)}
                  onCancel={() => setCanceling(item)}
                />
              </Box>
            </Box>
          );
        })}
        {query.hasNextPage && (
          <LoadMoreFooter
            failed={query.isFetchNextPageError}
            retryAt={retryDeadline(query)}
            isLoading={query.isFetching}
            onLoadMore={() =>
              void query.fetchNextPage({ cancelRefetch: false })
            }
          />
        )}
      </Stack>
      {editing && (
        <ScheduleMessageModal
          isOpen
          onClose={() => setEditing(null)}
          chatId={editing.chatId}
          editing={editing}
          maxLength={
            editing.channel === "INSTAGRAM"
              ? INSTAGRAM_TEXT_MAX_BYTES
              : OFFICIAL_TEXT_MAX
          }
        />
      )}
      <ConfirmDialog
        isOpen={!!canceling}
        onClose={() => setCanceling(null)}
        onConfirm={confirm}
        title={t("scheduled.cancelTitle")}
        description={t("scheduled.cancelDescription")}
        confirmLabel={t("scheduled.cancelConfirm")}
        isLoading={cancel.isPending}
      />
    </>
  );
}
