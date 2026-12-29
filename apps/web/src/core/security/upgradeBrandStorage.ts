import {
  STORAGE_KEYS,
  STORAGE_KEY_PREFIX,
} from "@/shared/constants/storageKeys";

// Run before i18next and next-themes read their initial values. Never transfer
// arbitrary session data or revive credentials from local storage.
export function upgradeBrandStorage() {
  function move(
    storage: Storage,
    key: string,
    oldKey = key.replace(STORAGE_KEY_PREFIX, "@pingo-web:"),
  ) {
    const value = storage.getItem(oldKey);
    if (value === null) return;
    if (storage.getItem(key) === null) storage.setItem(key, value);
    storage.removeItem(oldKey);
  }
  try {
    move(localStorage, "kacto-color-mode", "pingo-color-mode");
    move(localStorage, STORAGE_KEYS.language);
    move(localStorage, STORAGE_KEYS.devicesView);
    move(localStorage, STORAGE_KEYS.textSize);
    move(localStorage, STORAGE_KEYS.historySyncMinimized);
    move(localStorage, STORAGE_KEYS.lastPipeline);
    localStorage.removeItem("@pingo-web:sandbox-recent-recipients");
    move(sessionStorage, STORAGE_KEYS.emailVerifyToken);
  } catch {
    // Private browsing can disallow storage.
  }
}
upgradeBrandStorage();
