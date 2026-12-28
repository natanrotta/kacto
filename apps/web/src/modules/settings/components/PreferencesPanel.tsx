import { useMemo } from "react";

import { Icon, Text } from "@chakra-ui/react";

import { type ColorModePreference } from "@/design-system/primitives/color-mode";
import { SelectField } from "@/design-system/forms/SelectField";
import { FiMonitor, FiMoon, FiSun } from "@/design-system/foundations/icons";
import { Panel } from "@/design-system/layout/Panel";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/design-system/forms/SegmentedControl";
import { TEXT_SIZES, type TextSize } from "@/shared/utils/string/textSize";

import { SettingsSection } from "@/modules/settings/components/SettingsSection";
import { ThemePreview } from "@/modules/settings/components/ThemePreview";

import { usePreferencesPanelController } from "@/modules/settings/hooks/usePreferencesPanelController";

const THEMES = [
  { value: "light", icon: FiSun },
  { value: "dark", icon: FiMoon },
  { value: "system", icon: FiMonitor },
] as const;

const SAMPLE_SIZE: Record<TextSize, string> = { sm: "sm", md: "lg", lg: "2xl" };

/**
 * Preferências: the theme (the same one the account menu switches), the text
 * size of this browser and the language of the interface and of the e-mails.
 * Each applies at once.
 */
export function PreferencesPanel() {
  const {
    t,
    preference,
    textSize,
    language,
    languages,
    changeLanguage,
    pickTheme,
    pickTextSize,
  } = usePreferencesPanelController();

  const themeOptions = useMemo<SegmentedOption<ColorModePreference>[]>(
    () =>
      THEMES.map(({ value, icon: ThemeIcon }) => ({
        value,
        label: t(`preferences.theme.${value}`),
        icon: (
          <Icon boxSize="3.5">
            <ThemeIcon />
          </Icon>
        ),
        preview: <ThemePreview preference={value} />,
      })),
    [t],
  );

  const sizeOptions = useMemo<SegmentedOption<TextSize>[]>(
    () =>
      TEXT_SIZES.map((size) => ({
        value: size,
        label: t(`preferences.textSize.${size}`),
        description: t(`preferences.textSize.${size}Description`),
        icon: (
          <Text
            as="span"
            w="30px"
            fontSize={SAMPLE_SIZE[size]}
            fontWeight="600"
          >
            Aa
          </Text>
        ),
      })),
    [t],
  );

  return (
    <Panel>
      <SettingsSection
        title={t("preferences.theme.title")}
        description={t("preferences.theme.description")}
      >
        <SegmentedControl
          variant="card"
          ariaLabel={t("preferences.theme.title")}
          value={preference}
          onChange={pickTheme}
          options={themeOptions}
        />
      </SettingsSection>
      <SettingsSection
        title={t("preferences.textSize.title")}
        description={t("preferences.textSize.description")}
      >
        <SegmentedControl
          variant="card"
          ariaLabel={t("preferences.textSize.title")}
          value={textSize}
          onChange={pickTextSize}
          options={sizeOptions}
        />
      </SettingsSection>
      <SettingsSection
        title={t("preferences.language.title")}
        description={t("preferences.language.description")}
        isLast
      >
        <SelectField
          aria-label={t("preferences.language.label")}
          value={language}
          onChange={(value) => void changeLanguage(value)}
          options={languages.map(({ value, label }) => ({ value, label }))}
          data-cy="settings-language"
        />
      </SettingsSection>
    </Panel>
  );
}
