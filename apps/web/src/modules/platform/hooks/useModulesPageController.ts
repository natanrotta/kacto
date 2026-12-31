import { useTranslation } from "react-i18next";
import { publishSessionChange } from "@/core/http/sessionBoundary";
import { useRef, useState } from "react";
import { type PlatformFeature } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { useNotify } from "@/shared/hooks/useNotify";
const { platform } = repositories;
type Preview = Awaited<ReturnType<typeof platform.preview>>;
export function useModulesPageController() {
  const { t } = useTranslation("settings");
  const pending = useRef(false);
  const [id, setId] = useState("");
  const [account, setAccount] = useState<Preview>();
  const [keys, setKeys] = useState<PlatformFeature[]>([]);
  const [review, setReview] = useState<Preview>();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const { showError } = useNotify();
  async function run(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      setReview(undefined);
      showError(error);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function reset() {
    setReview(undefined);
    setConfirmed(false);
  }
  async function preview() {
    if (!account) return;
    const result = await platform.preview(account.accountId, keys);
    if (account.version !== result.version) {
      setAccount(undefined);
      throw new Error(t("modules.changed"));
    }
    setReview(result);
  }
  async function load() {
    reset();
    setAccount(undefined);
    const preview = await platform.preview(id.trim());
    setKeys(preview.selected);
    setAccount(preview);
  }
  const canSave =
    !!review &&
    !busy &&
    (review.removed.length > 0 ? confirmed : review.added.length > 0);
  async function save() {
    if (!review || !canSave) return;
    await platform.commit(review, confirmed);
    publishSessionChange();
    window.location.reload();
  }
  function identify(value: string) {
    reset();
    setAccount(undefined);
    setId(value);
  }
  function toggle(key: PlatformFeature, checked: boolean) {
    reset();
    setKeys((current) =>
      checked
        ? [...new Set([...current, key])]
        : current.filter((k) => k !== key),
    );
  }
  function rollback() {
    if (!account?.rollbackKeys) return;
    reset();
    setKeys(account.rollbackKeys);
  }
  return {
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
    load: () => run(load),
    preview: () => run(preview),
    save: () => run(save),
  };
}
