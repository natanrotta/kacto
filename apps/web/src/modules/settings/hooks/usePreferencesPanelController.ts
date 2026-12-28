import { flushSync } from "react-dom";

import { useTranslation } from "react-i18next";
import {
  useColorMode,
  type ColorModePreference,
} from "@/design-system/primitives/color-mode";

import { TEXT_SIZES, type TextSize } from "@/shared/utils/string/textSize";
import { originOf, playScreenTransition } from "@/design-system/motion";
import { useChangeLanguage } from "@/modules/auth";

import { useTextSize } from "@/modules/settings/hooks/useTextSize";

export function usePreferencesPanelController() {
  const { t } = useTranslation("settings");
  const { preference, setPreference } = useColorMode();
  const { textSize, changeTextSize } = useTextSize();
  const { language, languages, changeLanguage } = useChangeLanguage();

  // The control that was picked has the focus: the change spreads from it.
  const pickTheme = (value: ColorModePreference) =>
    void playScreenTransition(
      "ink",
      () => flushSync(() => setPreference(value)),
      originOf(document.activeElement),
    );
  const pickTextSize = (value: TextSize) =>
    void playScreenTransition(
      TEXT_SIZES.indexOf(value) > TEXT_SIZES.indexOf(textSize)
        ? "zoom-in"
        : "zoom-out",
      () => flushSync(() => changeTextSize(value)),
      originOf(document.activeElement),
    );
  return {
    t,
    preference,
    textSize,
    language,
    languages,
    changeLanguage,
    pickTheme,
    pickTextSize,
  };
}
