import { useFeature } from "@/core/access/FeatureContext";
import { Tooltip } from "@/design-system/primitives/tooltip";
import {
  refreshFeedback,
  useLoadingPhase,
  useEnterOnChange,
  MOTION,
} from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Activity, useRef } from "react";
import { Box, Flex, Heading, Icon, IconButton, Text } from "@chakra-ui/react";

import {
  FiSettings,
  FiCalendar,
  FiInbox,
  FiMessageCircle,
  FiPlus,
  FiLayers,
  FiUserRound,
} from "@/design-system/foundations/icons";
import { StatusDot } from "@/design-system/data/StatusBadge";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { PageIconTile } from "@/design-system/layout/PageIconTile";
import { PageTabs } from "@/design-system/navigation/PageTabs";
import { Tag } from "@/design-system/data/Tag";
import { ChatListSkeleton } from "@/modules/conversations/components/ChatListSkeleton";
import {
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { InboxTools } from "@/modules/conversations/components/InboxTools";
import { ChatConversation } from "@/modules/conversations/components/ChatConversation";
import { ChatSendsProvider } from "@/modules/conversations/context/ChatSendsProvider";
import { ChatListView } from "@/modules/conversations/components/ChatListView";
import { InboxFilterMenu } from "@/modules/conversations/components/InboxFilterMenu";
import { NewChatModal } from "@/modules/conversations/components/NewChatModal";

import type { InboxTab } from "@/modules/conversations/domain/entities/Conversation";
import { useInboxPageController } from "@/modules/conversations/hooks/useInboxPageController";

/** The API looks for people from this many characters; fewer find groups only. */
const MIN_PERSON_SEARCH = 3;
const TITLE_ID = "inbox-title";

/** The conversations of every device: the list (`.ilist`) beside the open
 *  conversation, side by side from `lg`, one at a time below it. */
export function InboxPage() {
  const canManageDevices = useFeature("DEVICES");
  const {
    t,
    tc,
    navigate,
    devicesQuery,
    wait,
    devices,
    deviceNames,
    filters,
    filter,
    closeChat,
    filtersOpen,
    filterDraft,
    setFiltersOpen,
    owners,
    ownerName,
    sectorName,
    hasDevices,
    inbox,
    prefetch,
    listedChat,
    linkedChat,
    openDevice,
    openChatNow,
    now,
    toolsOpen,
    setToolsOpen,
    showChat,
    handleOpen,
    isNewChatOpen,
    setNewChatOpen,
    listKey,
    tabs,
    chosenDevices,
    activeCount,
    periodLabel,
  } = useInboxPageController();
  const phase = useLoadingPhase(
    devicesQuery.isLoading || (hasDevices && inbox.isLoading),
    "primary",
  );

  const conversation = useRef<HTMLDivElement>(null);
  useEnterOnChange(conversation, openChatNow?.id, {
    opacity: 0.55,
    y: 0,
    x: 5,
    durationMs: MOTION.base,
  });

  const renderList = () => {
    if (phase !== "ready") {
      return (
        <DelayedSkeleton phase={phase}>
          <ChatListSkeleton rows={5} />
        </DelayedSkeleton>
      );
    }
    if (!hasDevices) {
      return devicesQuery.isError ? (
        // Not "you have no devices": only the list failed.
        <EmptyState
          size="sm"
          icon={FiInbox}
          title={t("error.title")}
          description={t("error.description")}
          actionLabel={tc("actions.retry")}
          actionDisabled={wait || devicesQuery.isFetching}
          onAction={() => void devicesQuery.refetch()}
        />
      ) : (
        <EmptyState
          size="sm"
          icon={FiInbox}
          title={t("noDevice.title")}
          description={t(
            canManageDevices ? "noDevice.description" : "noDevice.askAdmin",
          )}
          {...(canManageDevices && {
            actionLabel: t("noDevice.action"),
            onAction: () => navigate(ROUTE_PATHS.devices),
          })}
        />
      );
    }
    if (inbox.chats.length === 0) {
      if (inbox.isError) {
        return (
          <EmptyState
            size="sm"
            icon={FiInbox}
            title={t("error.title")}
            description={t("error.description")}
            actionLabel={tc("actions.retry")}
            actionDisabled={inbox.retryBlocked}
            onAction={() => void inbox.refetch()}
          />
        );
      }
      return filters.isFiltered ? (
        <EmptyState
          size="sm"
          icon={FiInbox}
          title={t("noMatch.title")}
          description={t("noMatch.description")}
          actionLabel={t("filters.clear")}
          onAction={filters.clear}
        />
      ) : (
        <EmptyState
          size="sm"
          icon={FiInbox}
          title={t("empty.title")}
          description={t("empty.description")}
        />
      );
    }
    return (
      <ChatListView
        key={listKey}
        chats={inbox.chats}
        deviceNames={deviceNames}
        selectedId={toolsOpen ? null : (openChatNow?.id ?? null)}
        now={now}
        // The old list on screen while a new one loads asks for no page: one
        // would be the new list's, and would restart its first load.
        hasNextPage={inbox.hasNextPage && !inbox.isPlaceholderData}
        isFetchingNextPage={inbox.isFetchingNextPage}
        retryBlocked={inbox.retryBlocked}
        hasLoadMoreFailed={inbox.hasLoadMoreFailed}
        onAtTopChange={inbox.onAtTopChange}
        onLoadMore={() => void inbox.fetchNextPage()}
        onOpen={handleOpen}
        onPrefetch={prefetch}
      />
    );
  };

  return (
    <ChatSendsProvider>
      <NewChatModal
        isOpen={isNewChatOpen}
        onClose={() => setNewChatOpen(false)}
        devices={devices}
        onStarted={handleOpen}
      />
      <Flex
        // The inbox bleeds to the panel's edges and fills what is left of it
        // (the shell's content is a growing flex column); a zero basis keeps the
        // chats from stretching it, so each side scrolls inside.
        flexGrow={1}
        flexBasis="0px"
        minH="420px"
        mx={PAGE_GUTTER_X_BLEED}
        mt={PAGE_GUTTER_TOP_BLEED}
        mb={PAGE_GUTTER_TOP_BLEED}
        overflow="hidden"
      >
        <Flex
          as="section"
          aria-labelledby={TITLE_ID}
          direction="column"
          display={{
            base: toolsOpen || openChatNow ? "none" : "flex",
            lg: "flex",
          }}
          w={{ base: "full", lg: "340px" }}
          flexShrink={0}
          minH={0}
          // The app's gray, as the conversation beside it (`chat.bg`).
          bg="bg.canvas"
          borderRightWidth={{ lg: "1px" }}
          borderColor="border.subtle"
        >
          {/* The same band as every page's header (`PageHeader`): the tile and
              the title sit where they sit everywhere, so switching pages
              moves nothing. */}
          <Flex
            align="center"
            gap="1.5"
            minH={{ base: "60px", md: "64px" }}
            px={PAGE_GUTTER_X}
            pt={{ base: 2.5, md: 3 }}
            pb={{ base: 2.5, md: 2 }}
          >
            <PageIconTile icon={FiMessageCircle} />
            <Heading
              as="h1"
              id={TITLE_ID}
              flex="1"
              minW={0}
              truncate
              textStyle="title"
              color="text.primary"
            >
              {t("title")}
            </Heading>
            <Tooltip
              content={t("newChat.open")}
              positioning={{ placement: "bottom" }}
              openDelay={350}
            >
              <IconButton
                variant="outline"
                size="sm"
                aria-label={t("newChat.open")}

                onClick={() => setNewChatOpen(true)}
                disabled={!hasDevices}
                data-cy="inbox-new-chat"
              >
                <Icon boxSize={4}>
                  <FiPlus />
                </Icon>
              </IconButton>
            </Tooltip>
            <InboxFilterMenu
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              filters={filterDraft}
              onApply={filterDraft.apply}
              activeCount={activeCount}
              periodLabel={filterDraft.periodLabel}
              owners={owners}
              sectorName={sectorName}
              devices={devices}
            />
            <Tooltip
              content={t("tools.title")}
              positioning={{ placement: "bottom" }}
              openDelay={350}
            >
              <IconButton
                size="sm"
                variant={toolsOpen ? "subtle" : "outline"}
                aria-label={t("tools.title")}

                aria-pressed={toolsOpen}
                data-cy="inbox-tools"
                onClick={() => setToolsOpen(!toolsOpen)}
              >
                <FiSettings />
              </IconButton>
            </Tooltip>
          </Flex>
          <Box px={PAGE_GUTTER_X} pb="1.5">
            <FilterBar
              size="sm"
              searchValue={filters.search}
              onSearchChange={filters.setSearch}
              searchPlaceholder={t("searchPlaceholder")}
              searchLabel={t("searchLabel")}
            />
            {isShortSearch(filters.search) ? (
              <Text
                mt="1"
                fontSize="xs"
                color="text.muted"
                aria-live="polite"
                data-cy="inbox-search-hint"
              >
                {t("searchTooShort", { count: MIN_PERSON_SEARCH })}
              </Text>
            ) : null}
          </Box>
          <PageTabs
            items={tabs}
            value={filter.tab}
            onChange={(value) => filters.setTab(value as InboxTab)}
            ariaLabel={t("tabs.label")}
            px={PAGE_GUTTER_X}
          />
          {activeCount > 0 ? (
            <Flex
              gap="1.5"
              wrap="wrap"
              px={PAGE_GUTTER_X}
              pt="2.5"
              maxH="88px"
              overflowY="auto"
              flexShrink={0}
              data-cy="inbox-tags"
            >
              {filter.service && (
                <Tag
                  icon={
                    <StatusDot
                      tone={filter.service === "open" ? "success" : "info"}
                    />
                  }
                  onRemove={() => filters.setService()}
                >
                  {t("filters.service")} · {t("service." + filter.service)}
                </Tag>
              )}
              {filter.reply && (
                <Tag
                  icon={
                    <StatusDot
                      tone={filter.reply === "waiting" ? "warning" : "info"}
                    />
                  }
                  onRemove={() => filters.setReply()}
                >
                  {t(`filters.${filter.reply}`)}
                </Tag>
              )}
              {filter.window && (
                <Tag
                  icon={
                    <StatusDot
                      tone={filter.window === "open" ? "success" : "error"}
                    />
                  }
                  onRemove={() => filters.setWindow()}
                >
                  {t(
                    filter.window === "open"
                      ? "filters.inside"
                      : "filters.outside",
                  )}
                </Tag>
              )}
              {sectorName && (
                <Tag icon={<FiLayers />} onRemove={() => filters.setSector()}>
                  {sectorName}
                </Tag>
              )}
              {ownerName && (
                <Tag
                  icon={<FiUserRound />}
                  onRemove={() => filters.setAssignee()}
                >
                  {ownerName}
                </Tag>
              )}
              {periodLabel ? (
                <Tag
                  icon={<FiCalendar />}
                  onRemove={() => filters.setPeriod(null)}
                >
                  {periodLabel}
                </Tag>
              ) : null}
              {filter.channel ? (
                <Tag
                  icon={<DeviceTypeIcon type={filter.channel} boxSize={3} />}
                  onRemove={() => filters.setChannel(null)}
                >
                  {tc(`deviceType.${filter.channel}`)}
                </Tag>
              ) : null}
              {chosenDevices.map((device) => (
                <Tag
                  key={device.id}
                  icon={<DeviceTypeIcon type={device.type} boxSize={3} />}
                  onRemove={() => filters.toggleDevice(device.id)}
                >
                  {device.name}
                </Tag>
              ))}
            </Flex>
          ) : null}
          <Flex
            direction="column"
            flex="1"
            minH={0}
            {...refreshFeedback(inbox.isPlaceholderData)}
          >
            {renderList()}
          </Flex>
        </Flex>

        <Box
          ref={conversation}
          display={{
            base: toolsOpen || openChatNow ? "block" : "none",
            lg: "block",
          }}
          flex="1"
          minW={0}
        >
          {toolsOpen ? (
            <InboxTools onClose={() => setToolsOpen(false)} onOpen={showChat} />
          ) : null}
          <Activity mode={toolsOpen ? "hidden" : "visible"}>
            {openChatNow && openDevice ? (
              <ChatConversation
                key={openChatNow.id}
                device={openDevice}
                chat={openChatNow}
                chatUpdatedAt={
                  listedChat ? inbox.updatedAt : linkedChat.dataUpdatedAt
                }
                now={now}
                onBack={closeChat}
              />
            ) : (
              <Flex h="full" align="center" justify="center" bg="chat.bg">
                <EmptyState
                  icon={FiInbox}
                  title={t("nothingOpen.title")}
                  description={t("nothingOpen.description")}
                />
              </Flex>
            )}
          </Activity>
        </Box>
      </Flex>
    </ChatSendsProvider>
  );
}

/** A term the API searches only among groups. */
function isShortSearch(search: string): boolean {
  const length = [...search.trim()].length;
  return length > 0 && length < MIN_PERSON_SEARCH;
}
