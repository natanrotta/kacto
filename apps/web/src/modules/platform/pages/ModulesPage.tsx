import { CheckboxField } from "@/design-system/forms/CheckboxField";
import { FormField } from "@/design-system/forms/FormField";
import { FieldError } from "@/design-system/forms/FieldError";

import { Button, Stack, Flex, Text, Heading } from "@chakra-ui/react";
import { PLATFORM_FEATURES } from "@pingo/shared-types";

import { useModulesPageController } from "@/modules/platform/hooks/useModulesPageController";

export default function ModulesPage() {
  const {
    t,
    id,
    identify,
    account,
    keys,
    toggle,
    rollback,
    review,
    confirmed,
    setConfirmed,
    busy,
    canSave,
    load,
    save,
    preview,
  } = useModulesPageController();

  return (
    <Stack maxW="760px" mx="auto" overflow="auto" p="6" gap="5">
      <Heading>{t("modules.title")}</Heading>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <Flex gap="2">
          <FormField
            flex="1"
            required
            placeholder={t("modules.id")}
            aria-label={t("modules.id")}
            value={id}
            disabled={busy}
            onChange={identify}
          />
          <Button type="submit" disabled={busy}>
            {t("modules.lookup")}
          </Button>
        </Flex>
      </form>
      {account && (
        <>
          <Heading size="md">
            {account.name} · v{account.version}
          </Heading>
          {account.rollbackKeys && (
            <Stack gap="1">
              <Button variant="outline" disabled={busy} onClick={rollback}>
                {t("modules.rollback")}
              </Button>
              <Text fontSize="sm">{t("modules.rollbackHelp")}</Text>
            </Stack>
          )}
          <Flex wrap="wrap" gap="4">
            {PLATFORM_FEATURES.map((key) => (
              <CheckboxField
                key={key}
                label={t(`features.${key}`)}
                disabled={busy}
                checked={keys.includes(key)}
                onChange={(checked) => toggle(key, checked)}
              />
            ))}
          </Flex>
          <Button disabled={busy} onClick={preview}>
            {t("modules.preview")}
          </Button>
          {review && (
            <>
              <Text>
                {t("modules.added")} ·{" "}
                {review.added.map((key) => t(`features.${key}`)).join(", ") ||
                  "—"}
              </Text>
              <Text>
                {t("modules.removed")} ·{" "}
                {review.removed.map((key) => t(`features.${key}`)).join(", ") ||
                  "—"}
              </Text>
              <Text>
                {t("modules.inactive")} ·{" "}
                {review.inactive
                  .map((key) => t(`features.${key}`))
                  .join(", ") || "—"}
              </Text>
              <Text>
                {t("modules.impact", {
                  members: review.affectedMembers,
                  invites: review.affectedInvitations,
                })}
              </Text>
              {!keys.length && (
                <FieldError fontSize="sm">{t("modules.empty")}</FieldError>
              )}
              {review.removed.length > 0 && (
                <CheckboxField
                  label={t("modules.confirm")}
                  checked={confirmed}
                  onChange={setConfirmed}
                />
              )}
              <Button disabled={!canSave} onClick={save}>
                {t("modules.save")}
              </Button>
            </>
          )}
        </>
      )}
    </Stack>
  );
}
