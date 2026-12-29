import { useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { type AccountBrandingDTO } from "@pingo/shared-types";
import { accountAccents } from "@pingo/theme";
import { useSaveBrandingMutation } from "@/modules/account";

import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { brandLogo } from "@/modules/settings/utils/brandLogo";

export function useBrandFormController({
  account,
  saved,
}: {
  account: string;
  saved: AccountBrandingDTO;
}) {
  const { t } = useTranslation("settings");
  const save = useSaveBrandingMutation(account);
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
  return {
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
  };
}
