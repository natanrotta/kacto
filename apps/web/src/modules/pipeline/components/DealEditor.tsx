import { WIDE_SHELL_QUERY } from "@/shared/constants/layout";
import { Box, chakra, useMediaQuery } from "@chakra-ui/react";

import { ContactFormFields } from "@/modules/contacts";
import { RecordFieldsPanel } from "@/modules/custom-fields";

import { DealFieldsTab } from "@/modules/pipeline/components/DealFieldsTab";
import { DealHistoryTab } from "@/modules/pipeline/components/DealHistoryTab";
import {
  FiBriefcase,
  FiLayoutTemplate,
  FiUserRound,
  FiClock,
} from "@/design-system/foundations/icons";

import { PageTabs } from "@/design-system/navigation/PageTabs";

import { useDealEditorController } from "@/modules/pipeline/hooks/useDealEditorController";
import type { DealTab } from "@/modules/pipeline/hooks/useDealEditorController";
import type { DealEditorProps } from "@/modules/pipeline/hooks/useDealEditorController";
export type { DealTab } from "@/modules/pipeline/hooks/useDealEditorController";

/** The forms of one deal (its own, its custom fields, its contact) and its history, mounted per deal (`key`): the
 *  forms start from it. */
export function DealEditor(props: DealEditorProps & { inChat?: boolean }) {
  const {
    formId,
    deal,
    contact,
    pipelineId,
    tags,
    agents,
    now,
    tab,
    onTabChange,
    t,
    contactForm,
    customFields,
    form,
    addNote,
    note,
    setNote,
    lostReason,
    setLostReason,
    change,
    saveNote,
    handleSubmit,
    stageOptions,
    hasContactError,
  } = useDealEditorController(props);

  const [wide] = useMediaQuery([WIDE_SHELL_QUERY], { ssr: false });
  const compact = !wide || props.inChat;
  const gutter = props.inChat ? 0 : { base: 3, md: 5 };
  return (
    <chakra.form
      id={formId}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      display="flex"
      flexDirection="column"
      flex="1"
      minH="0"
      data-cy="pipeline-deal-modal"
    >
      <PageTabs
        items={[
          {
            value: "deal",
            icon: !compact && <FiBriefcase />,
            label: t("deals.modal.tabs.deal"),
          },
          {
            value: "fields",
            icon: !compact && <FiLayoutTemplate />,
            label: t("deals.modal.tabs.fields"),
            ...(compact && { shortLabel: t("deals.modal.tabs.fieldsShort") }),
            hasAlert: customFields.isMissing,
            alertLabel: t("deals.modal.tabs.fieldsMissing"),
          },
          ...(props.inChat
            ? []
            : [
                {
                  value: "contact",
                  icon: !compact && <FiUserRound />,
                  label: t("deals.modal.tabs.contact"),
                  hasAlert: hasContactError,
                  alertLabel: t("deals.modal.tabs.contactError"),
                },
              ]),
          {
            value: "history",
            icon: !compact && <FiClock />,
            label: t("deals.modal.tabs.history"),
          },
        ]}
        value={tab}
        onChange={(value) => onTabChange(value as DealTab)}
        ariaLabel={t("deals.modal.tabs.label")}
        px={compact ? 1 : gutter}
        isFill={!props.inChat}
      >
        <Box
          px={gutter}
          py="4"
          flex="1"
          minH="0"
          overflowY={tab === "history" || tab === "fields" ? "auto" : undefined}
        >
          {tab === "deal" ? (
            <DealFieldsTab
              inChat={props.inChat}
              deal={deal}
              pipelineId={pipelineId}
              form={form}
              onChange={change}
              stageOptions={stageOptions}
              tags={tags}
              agents={agents}
              lostReason={lostReason}
              onLostReasonChange={setLostReason}
              now={now}
            />
          ) : tab === "fields" ? (
            <RecordFieldsPanel
              form={customFields}
              searchable
              singleColumn={props.inChat}
            />
          ) : tab === "contact" ? (
            <ContactFormFields
              form={contactForm}
              contact={contact}
              tags={tags}
            />
          ) : (
            <DealHistoryTab
              pipelineId={pipelineId}
              dealId={deal.id}
              note={note}
              onNoteChange={setNote}
              isAdding={addNote.isPending}
              onAdd={saveNote}
            />
          )}
        </Box>
      </PageTabs>
    </chakra.form>
  );
}
