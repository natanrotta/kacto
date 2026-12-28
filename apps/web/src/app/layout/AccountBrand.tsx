import { useLayoutEffect, type PropsWithChildren } from "react";
import { DEFAULT_BRANDING } from "@pingo/shared-types";
import { accountThemeVariables } from "@pingo/theme";
import { useColorMode } from "@/design-system/primitives/color-mode";
import { useBrandingQuery } from "@/modules/account";
import { setBrandName } from "@/shared/i18n";

import { BrandContext } from "./useAccountBrand";

/** Scope the document (including portals) to the active account only. */
export function AccountBrand({
  account,
  children,
}: PropsWithChildren<{ account: string }>) {
  const { data = DEFAULT_BRANDING } = useBrandingQuery(account);
  const { colorMode } = useColorMode();
  const { displayName, logo, theme } = data;

  useLayoutEffect(() => {
    const style = document.documentElement.style;
    const variables = accountThemeVariables(theme, colorMode);
    for (const [key, value] of Object.entries(variables))
      style.setProperty(key, value);
    return () => {
      for (const key of Object.keys(variables)) style.removeProperty(key);
    };
  }, [theme, colorMode]);

  useLayoutEffect(() => {
    const originalTitle = document.title;
    const icons = Array.from(
      document.querySelectorAll<HTMLLinkElement>(
        'link[rel="icon"],link[rel="apple-touch-icon"]',
      ),
      (link) => ({ link, href: link.href, type: link.type }),
    );
    if (displayName) document.title = displayName;
    setBrandName(displayName);
    if (logo)
      for (const { link } of icons) {
        link.type = "image/png";
        link.href = logo;
      }
    return () => {
      document.title = originalTitle;
      setBrandName(null);
      for (const { link, href, type } of icons) {
        link.type = type;
        link.href = href;
      }
    };
  }, [displayName, logo]);
  return <BrandContext.Provider value={data}>{children}</BrandContext.Provider>;
}
