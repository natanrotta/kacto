import { useRef, useState } from "react";
import { Box, Button, chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  ACCOUNT_THEMES,
  BRAND_NAME_LIMIT,
  DEFAULT_BRANDING,
  type AccountBrandingDTO,
} from "@pingo/shared-types";
import { accountAccents } from "@pingo/theme";
import { useBranding, useSaveBranding } from "@/modules/account";
import { FormField } from "@/shared/components/forms/FormField";
import { FiCheck, FiRotateCcw, FiUploadCloud } from "@/shared/components/icons";
import { BrandMark } from "@/shared/components/layout/BrandMark";
import { SectionCardSkeleton } from "@/shared/components/skeletons/SectionCardSkeleton";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Panel } from "@/shared/components/ui/Panel";
import { SaveButton } from "@/shared/components/ui/SaveButton";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { brandLogo } from "../utils/brandLogo";
import { SettingsSection } from "./SettingsSection";

export function AccountPanel({ account }: { account: string }) {
  const { t } = useTranslation("settings");
  const query = useBranding(account);
  if (query.isPending) return <SectionCardSkeleton />;
  if (!query.data)
    return (
      <EmptyState
        title={t("branding.loadError")}
        description={t("branding.retryHint")}
        actionLabel={t("common:actions.retry")}
        onAction={() => void query.refetch()}
      />
    );
  return <BrandForm account={account} saved={query.data} />;
}

function BrandForm({
  account,
  saved,
}: {
  account: string;
  saved: AccountBrandingDTO;
}) {
  const { t } = useTranslation("settings");
  const save = useSaveBranding(account);
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Partial<AccountBrandingDTO>>({});
  const { displayName, logo, theme } = { ...saved, ...draft };
  const name = displayName?.trim() || null;
  const dirty =
    name !== saved.displayName || theme !== saved.theme || logo !== saved.logo;
  const busy = reading || save.isPending;
  useUnsavedChangesGuard(dirty);

  async function pick(file: File) {
    setReading(true);
    setFailed(false);
    try {
      const result = await brandLogo(file);
      if (result) setDraft((current) => ({ ...current, logo: result }));
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setReading(false);
    }
  }

  const accent = accountAccents[theme];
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
      <Panel>
        <Flex
          align="center"
          gap="3"
          px="5"
          py="5"
          bg="bg.backdrop"
          style={{
            backgroundImage: `linear-gradient(110deg, ${accent.solid}80, transparent 85%)`,
          }}
        >
          <BrandMark logo={logo} decorative />
          <Box minW="0">
            <Text color="text.rail-hover" fontSize="xs">
              {t("branding.preview")}
            </Text>
            <Text
              color="text.rail-hover"
              fontSize="xl"
              fontWeight="semibold"
              truncate
            >
              {name ?? t("common:platform.name")}
            </Text>
          </Box>
        </Flex>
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
        <Flex
          justify="space-between"
          align="center"
          wrap="wrap"
          gap="2"
          px={{ base: 3, md: 5 }}
          py="4"
        >
          <Button
            variant="ghost"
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
        </Flex>
      </Panel>
    </form>
  );
}
