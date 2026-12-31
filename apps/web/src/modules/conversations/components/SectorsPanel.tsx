import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { PageTabs } from "@/design-system/navigation/PageTabs";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { Panel } from "@/design-system/layout/Panel";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import {
  Grid,
  Button,
  Stack,
  Text,
  Flex,
  IconButton,
  chakra,
} from "@chakra-ui/react";
import {
  SECTOR_NAME_LIMIT,
  PICKER_SEARCH_MAX_LENGTH,
  type AccountSeatDTO,
  type SectorDTO,
} from "@kacto/shared-types";
import {
  FiUsers,
  FiCheck,
  FiEdit2,
  FiLayers,
  FiPlus,
  FiX,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { DataTable } from "@/design-system/data/DataTable";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { FormField } from "@/design-system/forms/FormField";
import { SearchSelect } from "@/design-system/forms/SearchSelect";
import { SectorIcon } from "./SectorIcon";
import { SectorMemberFilter, PersonCard } from "./SectorMemberFilter";
import { useRef } from "react";
import { EmojiGrid } from "@/design-system/media/EmojiGrid";
import { TagColorPicker } from "@/modules/contacts";
import { useActiveSeat } from "@/modules/auth";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import {
  useSectorsPanelController,
  useSectorEditor,
} from "@/modules/conversations/hooks/useSectorsPanelController";

export function SectorsPanel() {
  const seat = useActiveSeat();
  const {
    t,
    search,
    term,
    member,
    setMember,
    setSearch,
    query,
    editing,
    detail,
    setEditing,
    deleting,
    setDeleting,
    remove,
    items,
  } = useSectorsPanelController();
  const phase = useLoadingPhase(query.isPending, "sectors");
  return (
    <>
      <SettingsHeader section="sectors">
        <Button size="sm" onClick={() => setEditing(null)}>
          <FiPlus />
          {t("common:actions.create")}
        </Button>
      </SettingsHeader>
      <Panel {...refreshFeedback(query.isPlaceholderData)}>
        {(items.length > 0 || search || term || member) && (
          <PanelToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("sector.search")}
            maxLength={PICKER_SEARCH_MAX_LENGTH}
          >
            {seat && (
              <SectorMemberFilter
                seat={seat}
                member={member}
                onChange={setMember}
              />
            )}
          </PanelToolbar>
        )}
        {phase !== "ready" ? (
          <TableSkeleton phase={phase} hasAvatar={false} columns={2} />
        ) : query.isError && !query.data ? (
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common:actions.retry")}
          </Button>
        ) : !items.length ? (
          term || member ? (
            <SearchEmptyState
              title={t("sector.noMatch")}
              onClear={() => {
                setSearch("");
                setMember(null);
              }}
            />
          ) : (
            <EmptyState
              icon={FiLayers}
              title={t("sector.empty")}
              description={t("sector.emptyDescription")}
            />
          )
        ) : null}
        {phase === "ready" && items.length > 0 && (
          <DataTable
            ariaLabel={t("sector.listLabel")}
            rows={items}
            getRowId={(item) => item.id}
            minWidth="320px"
            rowHeight="52px"
            columns={[
              {
                key: "name",
                header: t("sector.name"),
                render: (item) => (
                  <Flex gap="2" align="center">
                    <SectorIcon sector={item} size="md" />
                    <Text truncate fontWeight="medium" title={item.name}>
                      {item.name}
                    </Text>
                  </Flex>
                ),
              },
              {
                key: "members",
                header: t("sector.members"),
                render: (item) => (
                  <Text
                    color="text.secondary"
                    fontVariantNumeric="tabular-nums"
                  >
                    {item.memberCount ?? 0}
                  </Text>
                ),
              },
            ]}
            renderRowActions={(item) => (
              <ActionMenu
                triggerLabel={t("common:actions.forItem", { name: item.name })}
                items={[
                  {
                    label: t("common:actions.edit"),
                    icon: FiEdit2,
                    onClick: () => setEditing(item),
                  },
                  {
                    label: t("common:actions.delete"),
                    icon: FiTrash2,
                    isDanger: true,
                    onClick: () => setDeleting(item),
                  },
                ]}
              />
            )}
          />
        )}
        {phase === "ready" && query.hasNextPage && (
          <LoadMoreFooter
            failed={query.isFetchNextPageError}
            retryAt={retryDeadline(query)}
            isLoading={query.isFetching}
            onLoadMore={() =>
              void query.fetchNextPage({ cancelRefetch: false })
            }
          />
        )}
      </Panel>
      {seat &&
        editing !== undefined &&
        (editing && !detail.items[0]?.members ? (
          <AppModal
            isOpen
            onClose={() => setEditing(undefined)}
            title={t("sector.edit")}
            maxW="820px"
          >
            {detail.query.isFetching ? (
              <LoadingIndicator size="sm" />
            ) : (
              <Stack>
                <Text>{t("sector.unavailable")}</Text>
                <Button
                  variant="outline"
                  onClick={() => void detail.query.refetch()}
                >
                  {t("common:actions.retry")}
                </Button>
              </Stack>
            )}
          </AppModal>
        ) : (
          <SectorEditor
            seat={seat}
            item={editing ? detail.items[0]! : null}
            close={() => setEditing(undefined)}
          />
        ))}
      <ConfirmDialog
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting)
            remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
        }}
        title={t("sector.delete")}
        description={t("sector.confirm", { title: deleting?.name })}
        confirmLabel={t("common:actions.delete")}
        isLoading={remove.isPending}
      />
    </>
  );
}

function SectorEditor({
  seat,
  item,
  close,
}: {
  seat: AccountSeatDTO;
  item: SectorDTO | null;
  close: () => void;
}) {
  const {
    t,
    name,
    changeName,
    tab,
    setTab,
    emoji,
    setEmoji,
    color,
    setColor,
    members,
    atLimit,
    toggle,
    search,
    setSearch,
    setOpen,
    options,
    list,
    disabled,
    save,
    conflict,
    submit,
  } = useSectorEditor(seat, item, close);
  const input = useRef<HTMLInputElement>(null);
  return (
    <AppModal
      isOpen
      onClose={close}
      title={t(item ? "sector.edit" : "sector.create")}
      description={t("sector.description")}
      maxW="820px"
      primaryActionLabel={t(
        item ? "common:actions.save" : "common:actions.create",
      )}
      primaryActionIcon={item ? <FiCheck /> : <FiPlus />}
      cancelActionIcon={<FiX />}
      footerLeft={
        <Flex
          gap="2"
          display={{ base: "none", md: "flex" }}
          align="center"
          minW={0}
          maxW="300px"
        >
          <Text textStyle="overline" color="text.muted">
            {t("sector.preview")}
          </Text>
          <SectorIcon sector={{ emoji, color }} />
          <Text fontSize="sm" fontWeight="medium" truncate>
            {name.trim() || t("sector.previewEmpty")}
          </Text>
        </Flex>
      }
      primaryActionFormId="sector-editor"
      isPrimaryDisabled={disabled}
      isPrimaryLoading={save.isPending}
      isLocked={save.isPending}
    >
      <chakra.form
        id="sector-editor"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Flex display={{ base: "block", md: "none" }} mb="3">
          <PageTabs
            px="0"
            ariaLabel={t("sector.label")}
            value={tab}
            onChange={setTab}
            items={[
              { value: "sector", label: t("sector.label") },
              {
                value: "members",
                label: t("sector.members"),
                count: members.length,
              },
            ]}
          />
        </Flex>
        <Grid
          templateColumns={{
            base: "minmax(0,1fr)",
            md: "repeat(2,minmax(0,1fr))",
          }}
          gap={{ base: "4", md: "5" }}
        >
          <Stack
            gap="4"
            minW="0"
            display={{ base: tab === "sector" ? "flex" : "none", md: "flex" }}
          >
            <FormField
              ref={input}
              label={t("sector.name")}
              startElement={<SectorIcon sector={{ emoji, color }} />}
              placeholder={t("sector.placeholder")}
              value={name}
              onChange={changeName}
              maxLength={SECTOR_NAME_LIMIT}
              autoFocus
              autoComplete="off"
              error={conflict ? t("sector.duplicate") : undefined}
            />
            <Stack gap="2">
              <Text textStyle="label" fontSize="sm">
                {t("sector.color")}
              </Text>
              <TagColorPicker value={color} onChange={setColor} />
            </Stack>
            <Stack gap="2">
              <Text textStyle="label" fontSize="sm">
                {t("sector.emoji")}
              </Text>
              <EmojiGrid
                value={emoji}
                dataCy="sector-emoji"
                label={t("sector.emoji")}
                moreLabel={t("sector.more")}
                onChange={(value) => {
                  setEmoji(value);
                  requestAnimationFrame(() =>
                    input.current?.focus({ preventScroll: true }),
                  );
                }}
              />
            </Stack>
          </Stack>
          <Stack
            minW={0}
            gap="3"
            borderColor="border.subtle"
            display={{ base: tab === "members" ? "flex" : "none", md: "flex" }}
            borderInlineStartWidth={{ md: "1px" }}
            ps={{ md: "5" }}
          >
            <SearchSelect
              label={t("sector.members")}
              isDisabled={atLimit}
              placeholder={
                atLimit
                  ? t("sector.limit", { count: members.length })
                  : t("sector.select")
              }
              searchPlaceholder={t("sector.find")}
              emptyText={t("sector.noUsers")}
              value={null}
              data-cy="sector-members"
              maxLength={PICKER_SEARCH_MAX_LENGTH}
              search={search}
              onSearchChange={setSearch}
              onOpenChange={setOpen}
              items={options}
              getKey={(m) => m.id}
              isSelected={(option) => members.some((m) => m.id === option.id)}
              isMultiple
              onSelect={toggle}
              renderItem={(person) => <PersonCard person={person} />}
              isLoading={list.isLoading}
              hasMore={list.hasNextPage || list.isError}
              loadFailed={list.isError}
              retryAt={retryDeadline(list)}
              isLoadingMore={list.isFetchingNextPage}
              onLoadMore={() =>
                void (list.data
                  ? list.fetchNextPage({ cancelRefetch: false })
                  : list.refetch())
              }
            />
            {members.length ? (
              <Stack
                gap="2"
                flex={{ md: "1 1 0px" }}
                minH="0"
                maxH={{
                  base: "min(324px, max(84px, 100dvh - 460px))",
                  md: "none",
                }}
                overflowY="auto"
                overscrollBehavior="contain"
                data-cy="sector-member-list"
              >
                {members.map((person) => (
                  <Flex
                    flexShrink={0}
                    key={person.id}
                    align="center"
                    gap="2"
                    borderRadius="lg"
                    p="2.5"
                    bg="bg.muted"
                  >
                    <PersonCard person={person} />
                    <IconButton
                      size="xs"
                      type="button"
                      variant="ghost"
                      color="text.muted"
                      aria-label={t("sector.removeMember", {
                        name: person.name,
                      })}
                      onClick={() => toggle(person)}
                    >
                      <FiX />
                    </IconButton>
                  </Flex>
                ))}
              </Stack>
            ) : (
              <Flex flex="1" align="center" justify="center">
                <EmptyState
                  size="sm"
                  icon={FiUsers}
                  title={t("sector.noMembers")}
                  description={t("sector.membersHint")}
                />
              </Flex>
            )}
          </Stack>
        </Grid>
      </chakra.form>
    </AppModal>
  );
}
