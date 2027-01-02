import "./core/security/upgradeBrandStorage";
import { STORAGE_KEYS } from "@/shared/constants/storageKeys";
import "./core/security/invitation";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, matchPath } from "react-router-dom";
import { ROUTE_PATHS } from "./app/router/RoutePaths";
import { initErrorReporter } from "./shared/lib/error-reporter";
import { installStaleChunkReloadListener } from "./app/router/chunkReload";
import { applyTextSize, readTextSize } from "./shared/utils/string/textSize";
// Geist and Geist Mono, self-hosted by the design system: no third-party font request.
import "@kacto/theme/fonts";
import "./shared/i18n";
import { App } from "./app/App";
import { guardHistoryNavigation } from "./shared/hooks/useUnsavedChangesGuard";

try {
  localStorage.removeItem(STORAGE_KEYS.sandboxRecentRecipients);
} catch {
  /* Storage may be disabled. */
}
const routes = Object.values(ROUTE_PATHS);
initErrorReporter(
  (pathname) =>
    routes.find((path) => matchPath(path, pathname)) ?? ROUTE_PATHS.notFound,
);
window.addEventListener("popstate", guardHistoryNavigation, true);
// Self-heal a stale chunk graph (a new deploy in prod / a Vite re-optimize in
// dev) by reloading once when a dynamic import fails outside a lazy boundary.
installStaleChunkReloadListener();
// Before the first paint, so the text does not jump to the chosen size.
applyTextSize(readTextSize());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
