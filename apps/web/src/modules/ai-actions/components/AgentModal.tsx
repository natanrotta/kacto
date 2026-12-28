import { RoutingEditor } from "@/modules/ai-actions/components/RoutingEditor";

import { Box, Button, Icon, Stack } from "@chakra-ui/react";

import { FiTrash2 } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { CopyField } from "@/design-system/forms/CopyField";
import { Notice } from "@/design-system/feedback/Notice";
import { PageTabs } from "@/design-system/navigation/PageTabs";

import { AgentDataFields } from "@/modules/ai-actions/components/AgentDataFields";
import { AgentHearsFields } from "@/modules/ai-actions/components/AgentHearsFields";
import { AgentInstructionsField } from "@/modules/ai-actions/components/AgentInstructionsField";
import { AgentPolicyEditor } from "@/modules/ai-actions/components/AgentPolicyEditor";
import { AgentQueueTab } from "@/modules/ai-actions/components/AgentQueueTab";

import { useAgentModalController } from "@/modules/ai-actions/hooks/useAgentModalController";
import type { AgentModalTab } from "@/modules/ai-actions/hooks/useAgentModalController";
import type { AgentModalProps } from "@/modules/ai-actions/hooks/useAgentModalController";

/**
 * An agent: who it is, how it should work, what it may do without a person,
 * what wakes it and the queue of what did. A new webhook has its secret shown
 * here once.
 */
export function AgentModal(props: AgentModalProps) {
  const {
    isOpen,
    onClose,
    agent,
    t,
    deleteAgent,
    formData,
    errors,
    isDirty,
    setField,
    tab,
    setTab,
    secret,
    isDeleting,
    setIsDeleting,
    isSaving,
    handleSave,
    closeDelete,
    confirmDelete,
  } = useAgentModalController(props);

  if (secret !== null) {
    return (
      <AppModal
        isOpen={isOpen}
        onClose={onClose}
        title={t("agent.secret.title")}
        primaryActionLabel={t("agent.secret.done")}
        onPrimaryAction={onClose}
        // A stray click must not lose a value that is never shown again.
        isDismissible={false}
      >
        <Stack gap={4}>
          <Notice tone="warning">{t("agent.secret.description")}</Notice>
          <CopyField
            label={t("agent.secret.label")}
            copyLabel={t("agent.secret.copy")}
            value={secret}
          />
        </Stack>
      </AppModal>
    );
  }

  return (
    <>
      <AppModal
        isOpen={isOpen}
        onClose={onClose}
        title={t(agent ? "agent.editTitle" : "agent.newTitle")}
        size="lg"
        primaryActionLabel={t("agent.save")}
        hideFooter={tab === "routing"}
        submitOnEnter={tab !== "routing"}
        onPrimaryAction={handleSave}
        isPrimaryLoading={isSaving}
        isPrimaryDisabled={!formData.name.trim()}
        // A stray click must not lose a long text that was not saved.
        isDismissible={!isDirty}
        // The answer may carry the only copy of the secret: it must land here.
        isLocked={isSaving}
        scrollBehavior="inside"
        isBodyFlush
        isBodyFill
        isTabbed
        footerLeft={
          agent ? (
            <Button
              variant={"dangerOutline" as "outline"}
              disabled={isSaving}
              onClick={() => setIsDeleting(true)}
            >
              <Icon boxSize={3.5}>
                <FiTrash2 />
              </Icon>
              {t("agent.delete")}
            </Button>
          ) : undefined
        }
      >
        <PageTabs
          items={[
            { value: "data", label: t("agent.tabs.data") },
            { value: "instructions", label: t("agent.tabs.instructions") },
            { value: "policy", label: t("agent.tabs.policy") },
            { value: "hears", label: t("agent.tabs.hears") },
            ...(agent
              ? [
                  { value: "routing", label: t("op.title") },
                  { value: "queue", label: t("agent.tabs.queue") },
                ]
              : []),
          ]}
          value={tab}
          onChange={(value) => setTab(value as AgentModalTab)}
          ariaLabel={t("agent.tabs.label")}
          px="5"
          isFill
        >
          {tab === "policy" ? (
            <AgentPolicyEditor
              policy={formData.policy}
              onChange={(kind, mode) =>
                setField("policy", { ...formData.policy, [kind]: mode })
              }
            />
          ) : (
            <Box flex="1" minH="0" overflowY="auto">
              <Box px="5" py="4">
                {tab === "data" ? (
                  <AgentDataFields
                    agent={agent}
                    formData={formData}
                    errors={errors}
                    setField={setField}
                  />
                ) : tab === "instructions" ? (
                  <AgentInstructionsField
                    formData={formData}
                    errors={errors}
                    setField={setField}
                  />
                ) : tab === "hears" ? (
                  <AgentHearsFields
                    formData={formData}
                    errors={errors}
                    setField={setField}
                  />
                ) : agent && tab === "routing" ? (
                  <RoutingEditor agent={agent} />
                ) : agent ? (
                  <AgentQueueTab agent={agent} />
                ) : null}
              </Box>
            </Box>
          )}
        </PageTabs>
      </AppModal>

      <ConfirmDialog
        isOpen={isDeleting}
        onClose={closeDelete}
        onConfirm={confirmDelete}
        title={t("agent.deleteConfirm.title")}
        description={t("agent.deleteConfirm.description", {
          name: agent?.name ?? "",
        })}
        confirmLabel={t("agent.deleteConfirm.confirm")}
        isLoading={deleteAgent.isPending}
        isDanger
      />
    </>
  );
}
