import { Button, Input, Skeleton, Stack, Text } from "@chakra-ui/react";
import { FiUsers } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { Checkbox } from "@/design-system/primitives/checkbox";
import { Notice } from "@/design-system/feedback/Notice";
import { useMergeContactsController } from "../../hooks/useMergeContactsController";

export function MergeContacts({
  ids,
  onDone,
  busy,
}: {
  ids: string[];
  onDone: () => void;
  busy: boolean;
}) {
  const {
    open,
    start,
    switchPrimary,
    preview,
    mutation,
    t,
    ready,
    errorText,
    typed,
    type,
    close,
    confirm,
    secondaryFields,
    toggle,
  } = useMergeContactsController(ids, onDone);
  const plan = preview.data;
  return (
    <>
      <Button size="sm" variant="ghost" onClick={start} disabled={busy}>
        <FiUsers />
        {t("merge.action")}
      </Button>
      {open && (
        <AppModal
          title={t("merge.title")}
          isOpen
          onClose={close}
          primaryActionLabel={t("merge.action")}
          isPrimaryDisabled={!ready}
          isPrimaryLoading={mutation.isPending}
          onPrimaryAction={confirm}
        >
          <Stack gap={4}>
            {preview.isFetching || preview.isPending ? (
              <Skeleton h={32} />
            ) : preview.isError || mutation.isError || !plan ? (
              <Notice tone="error">{errorText()}</Notice>
            ) : (
              <>
                <Notice tone="warning">
                  {t("merge.notice", { deals: plan.deals, chats: plan.chats })}
                </Notice>
                {plan.joinedChats ? (
                  <Notice>
                    {t("merge.joined", { total: plan.joinedChats })}
                  </Notice>
                ) : null}
                {plan.heldMessages ? (
                  <Notice>
                    {t("merge.held", { total: plan.heldMessages })}
                    {plan.remainingMessages
                      ? " " +
                        t("merge.remaining", { total: plan.remainingMessages })
                      : null}
                  </Notice>
                ) : null}
                {plan.people.map((p, i) => (
                  <Stack key={p.id} gap={1}>
                    <Text fontSize="xs" color="text.muted">
                      {t(i ? "merge.secondary" : "merge.primary")}
                    </Text>
                    <Text fontWeight="medium" overflowWrap="anywhere">
                      {p.name}
                    </Text>
                    <Text fontSize="sm" overflowWrap="anywhere">
                      {[p.email, p.phone].filter(Boolean).join(" · ")}
                    </Text>
                  </Stack>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={switchPrimary}
                >
                  {t("merge.switch")}
                </Button>
                {plan.conflicts.map((field) => (
                  <Checkbox
                    key={field.id}
                    checked={secondaryFields.includes(field.id)}
                    onCheckedChange={() => toggle(field.id)}
                    disabled={mutation.isPending}
                  >
                    <Text overflowWrap="anywhere">
                      {t("merge.value", {
                        name: field.label,
                        old: field.primary,
                        next: field.secondary,
                      })}
                    </Text>
                  </Checkbox>
                ))}
                <Text fontSize="sm">
                  {t("merge.prompt", { word: t("merge.keyword") })}
                </Text>
                <Input
                  aria-label={t("merge.title")}
                  autoComplete="off"
                  value={typed}
                  onChange={(e) => type(e.target.value)}
                  disabled={mutation.isPending}
                />
              </>
            )}
          </Stack>
        </AppModal>
      )}
    </>
  );
}
