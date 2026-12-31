import { CheckboxField } from "@/design-system/forms/CheckboxField";
import { useOptionSearch } from "@/design-system/forms/useOptionSearch";
import { OptionSearch } from "@/design-system/forms/OptionSearch";
import { FiSettings, FiLayers } from "@/design-system/foundations/icons";
import {
  MenuRoot,
  MenuTrigger,
  MenuContent,
  MenuItem,
} from "@/design-system/primitives/menu";
import { useTranslation } from "react-i18next";
import {
  Box,
  Button,
  Flex,
  IconButton,
  Icon,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import {
  useChatDealEditorController,
  type ChatDealEditorProps,
} from "@/modules/pipeline/hooks/useChatDealEditorController";
import { DealEditor } from "./DealEditor";
import { OriginModal } from "./OriginModal";
import { CloseDealModal } from "./CloseDealModal";
import { StagesEditorModal } from "./StagesEditorModal";

const FORM_ID = "chat-deal-form";
export function ChatDealEditor(props: ChatDealEditorProps) {
  const {
    t,
    query,
    timeline,
    link,
    detail,
    agents,
    tab,
    setTab,
    state,
    setState,
    panel,
    setPanel,
    groups,
    closing,
    setClosing,
    status,
    move,
    version,
    closePanel,
    changeStatus,
    moveStage,
    refresh,
  } = useChatDealEditorController(props);
  const { t: tc } = useTranslation("conversations");
  const search = useOptionSearch();
  const actions = (["origin", "stages"] as const)
    .map((key) => ({
      key,
      label: t(key === "origin" ? "originModal.editTitle" : "settings.stages"),
    }))
    .filter((action) => search.matches(action.label));
  const deal = query.data;
  const pipeline = detail.data;
  if (query.isError || detail.isError)
    return (
      <Stack>
        <Text>{t("deals.modal.loadError")}</Text>
        <Button
          variant="outline"
          onClick={() => {
            void query.refetch();
            void detail.refetch();
          }}
        >
          {t("error.retry")}
        </Button>
      </Stack>
    );
  if (!deal || !pipeline) return <Skeleton h="40" />;
  if (
    deal.contact.id !== props.contact.id ||
    deal.pipelineId !== pipeline.pipeline.id
  )
    return <Text>{t("deals.modal.notFound")}</Text>;
  const busy = state.isSaving || move.isPending || status.isPending;
  const stageIndex = pipeline.stages.findIndex(
    (item) => item.id === deal.stageId,
  );
  return (
    <Stack gap="4" data-cy="chat-deal-editor">
      <Stack gap="3" p="3.5" bg="bg.canvas" borderRadius="xl">
        <Flex align="center" gap="3">
          <Flex
            align="center"
            justify="center"
            bg="bg.brand.subtle"
            color="text.brand"
            boxSize="9"
            borderRadius="lg"
          >
            <Icon boxSize="4">
              <FiLayers />
            </Icon>
          </Flex>
          <Box flex="1" minW={0}>
            <Text color="text.muted" fontSize="xs" truncate>
              {props.selected.groupName} · {pipeline.pipeline.name}
            </Text>
            <Text fontSize="sm" fontWeight="semibold" truncate>
              {props.selected.stageName}
            </Text>
          </Box>
          <MenuRoot
            lazyMount
            unmountOnExit
            typeahead={false}
            onOpenChange={({ open }) => {
              if (!open) search.reset();
            }}
            positioning={{ placement: "bottom-end" }}
          >
            <MenuTrigger asChild>
              <IconButton
                size="xs"
                variant="outline"
                aria-label={tc("tools.pipeline")}
                disabled={busy}
              >
                <FiSettings />
              </IconButton>
            </MenuTrigger>
            <MenuContent minW="220px">
              <OptionSearch search={search} empty={!actions.length} />
              {actions.map(({ key, label }) => (
                <MenuItem key={key} value={key} onClick={() => setPanel(key)}>
                  {label}
                </MenuItem>
              ))}
            </MenuContent>
          </MenuRoot>
        </Flex>
        <Flex gap="1" aria-hidden>
          {pipeline.stages.map((stage, index) => (
            <Box
              key={stage.id}
              title={stage.name}
              h="1"
              flex="1"
              borderRadius="full"
              bg={index <= stageIndex ? "border.brand" : "border.default"}
            />
          ))}
        </Flex>
      </Stack>
      {props.chatId && timeline.data && (
        <CheckboxField
          label={t("timeline.link")}
          description={t("timeline.description")}
          checked={timeline.data.linked}
          disabled={link.isPending || timeline.isFetching}
          onChange={(value) => link.mutate(value)}
        />
      )}
      <DealEditor
        key={version}
        inChat
        formId={FORM_ID}
        contact={props.contact}
        tags={props.tags}
        areTagsLoaded={props.areTagsLoaded}
        now={props.now}
        deal={deal}
        pipelineId={props.selected.pipelineId}
        stages={pipeline.stages}
        agents={(agents.data ?? []).filter((a) => a.active)}
        tab={tab}
        onTabChange={setTab}
        onStateChange={setState}
        onDone={refresh}
        onCloseDeal={(_, next) => setClosing(next)}
        onMoveStage={(_, stage) => moveStage(stage)}
        onReopen={() => changeStatus("OPEN")}
      />
      <Button
        type="submit"
        form={FORM_ID}
        alignSelf="end"
        loading={busy}
        disabled={!state.hasChanges}
      >
        {t("deals.modal.save")}
      </Button>
      {panel === "origin" && (
        <OriginModal
          isOpen
          groups={groups.data ?? []}
          origin={pipeline.pipeline}
          onClose={closePanel}
        />
      )}
      {panel === "stages" && (
        <StagesEditorModal isOpen detail={pipeline} onClose={closePanel} />
      )}
      {closing && (
        <CloseDealModal
          isOpen
          name={deal.contact.name}
          status={closing}
          isSaving={status.isPending}
          onClose={() => setClosing(null)}
          onConfirm={(reason) => changeStatus(closing, reason)}
        />
      )}
    </Stack>
  );
}
