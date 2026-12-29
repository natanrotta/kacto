import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";

import { Box, Button, chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";

import {
  ACCOUNT_THEMES,
  BRAND_NAME_LIMIT,
  DEFAULT_BRANDING,
  type AccountBrandingDTO,
} from "@pingo/shared-types";
import { accountAccents } from "@pingo/theme";

import { FormField } from "@/design-system/forms/FormField";
import {
  FiCheck,
  FiRotateCcw,
  FiUploadCloud,
} from "@/design-system/foundations/icons";
import { BrandHeader } from "@/entities/branding/BrandHeader";
import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";
import { Panel } from "@/design-system/layout/Panel";
import { SaveButton } from "@/design-system/actions/SaveButton";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";

import { SettingsSection } from "@/modules/settings/components/SettingsSection";
import { useAccountPanelController } from "@/modules/settings/hooks/useAccountPanelController";
import { useBrandFormController } from "@/modules/settings/hooks/useBrandFormController";

export function AccountPanel(props: { account: string }) {
  const { account, t, query } = useAccountPanelController(props);

  if (query.isPending)
    return (
      <>
        <SettingsHeader section="account" />
        <SectionCardSkeleton />
      </>
    );
  if (!query.data)
    return (
      <>
        <SettingsHeader section="account" />
        <Panel p="5">
          <RetryNotice
            title={t("branding.loadError")}
            description={t("branding.retryHint")}
            retryLabel={t("common:actions.retry")}
            onRetry={() => void query.refetch()}
          />
        </Panel>
      </>
    );
  return <BrandForm account={account} saved={query.data} />;
}

function BrandForm(props: { account: string; saved: AccountBrandingDTO }) {
  const {
    t,
    save,
    input,
    reading,
    failed,
    setFailed,
    draft,
    setDraft,
    displayName,
    logo,
    theme,
    name,
    dirty,
    busy,
    pick,
    accent,
  } = useBrandFormController(props);

  const options = ACCOUNT_THEMES.map((value) => ({
    value,
    label: t(`branding.themes.${value}`),
    icon: (
      <Flex
        boxSize="full"
        align="center"
        justify="center"
        rounded="full"
        style={{ background: accountAccents[value].solid }}
        borderWidth="1px"
        borderColor="text.onBrand"
      >
        {theme === value && (
          <Icon boxSize="2.5" color="text.onBrand">
            <FiCheck />
          </Icon>
        )}
      </Flex>
    ),
  }));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!dirty || busy) return;
        save.mutate(
          { displayName: name, theme, logo },
          { onSuccess: () => setDraft({}) },
        );
      }}
    >
      <SettingsHeader section="account">
        <Button
          variant="outline"
          type="button"
          size="sm"
          disabled={busy || (!displayName && !logo && theme === "default")}
          onClick={() => {
            setDraft(DEFAULT_BRANDING);
            setFailed(false);
          }}
        >
          <FiRotateCcw />
          {t("branding.reset")}
        </Button>
        <SaveButton
          type="submit"
          isDirty={dirty}
          isSaving={save.isPending}
          disabled={busy}
        />
      </SettingsHeader>
      <Panel>
        <BrandHeader
          displayName={name}
          logo={logo}
          theme={theme}
          previewLabel={t("branding.preview")}
        />
        <SettingsSection
          title={t("branding.identity")}
          description={t("branding.identityHint")}
        >
          <Stack gap="3">
            <FormField
              label={t("branding.name")}
              maxLength={BRAND_NAME_LIMIT}
              placeholder={t("common:platform.name")}
              value={displayName ?? ""}
              disabled={busy}
              onChange={(value) => setDraft({ ...draft, displayName: value })}
            />
            <Box>
              <input
                ref={input}
                hidden
                type="file"
                data-cy="brand-logo"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void pick(file);
                }}
              />
              <Flex gap="2" wrap="wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  loading={reading}
                  onClick={() => input.current?.click()}
                >
                  <FiUploadCloud />
                  {t(logo ? "branding.replace" : "branding.upload")}
                </Button>
                {logo && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      setDraft({ ...draft, logo: null });
                      setFailed(false);
                    }}
                  >
                    {t("branding.remove")}
                  </Button>
                )}
              </Flex>
              <Text mt="1.5" fontSize="xs" color="text.muted">
                {t("branding.logoHint")}
              </Text>
              {failed && (
                <Text mt="1" fontSize="sm" role="alert" color="status.error.fg">
                  {t("branding.invalid")}
                </Text>
              )}
            </Box>
          </Stack>
        </SettingsSection>
        <SettingsSection
          isLast
          title={t("branding.theme")}
          description={t("branding.themeHint")}
        >
          <chakra.fieldset
            disabled={busy}
            minW="0"
            css={{
              "--chakra-colors-bg-brand-solid": accent.solid,
              "--chakra-shadows-shadow-solid": "none",
              "& [role=radiogroup]": {
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(min(100%, 118px), 1fr))",
              },
            }}
          >
            <SegmentedControl
              variant="grid"
              options={options}
              ariaLabel={t("branding.theme")}
              value={theme}
              onChange={(value) => setDraft({ ...draft, theme: value })}
            />
          </chakra.fieldset>
        </SettingsSection>
      </Panel>
    </form>
  );
}
