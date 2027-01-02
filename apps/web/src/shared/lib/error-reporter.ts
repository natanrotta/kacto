import Bugsnag, { type Event } from "@bugsnag/js";
import BugsnagPerformance, {
  DefaultRoutingProvider,
} from "@bugsnag/browser-performance";
import { isChunkLoadError } from "@/core/errors/chunkError";
import { resolveApiUrl } from "@/core/http/apiUrl";
import { APP_VERSION } from "@/shared/appVersion";

export type ErrorReportEvent = Event;
type RouteTemplate = (pathname: string) => string;

let started = false;

function parseUrl(raw: string) {
  try {
    return new URL(raw, window.location.origin);
  } catch {
    return null;
  }
}

// Never include a signed asset URL, a customer host or dynamic API parameters.
function networkUrl(raw: string): string | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const base = resolveApiUrl();
  const api = new URL(base);
  if (
    url.origin === api.origin &&
    url.pathname.startsWith(api.pathname + "/")
  ) {
    const resource = url.pathname.slice(api.pathname.length + 1).split("/")[0];
    return (
      base + "/" + (resource && /^[a-z-]+$/.test(resource) ? resource : "other")
    );
  }
  if (
    url.origin === window.location.origin &&
    url.pathname.startsWith("/assets/")
  ) {
    return url.origin + "/assets";
  }
  return null;
}

function cleanBreadcrumb(
  metadata: Record<string, unknown>,
  route: RouteTemplate,
) {
  // Browser history stores arbitrary objects, including pending form state.
  delete metadata.state;
  delete metadata.prevState;
  delete metadata.title;
  stripBreadcrumbUrls(metadata);
  for (const field of ["from", "to"]) {
    const value = metadata[field];
    if (typeof value === "string") {
      const url = parseUrl(value);
      metadata[field] = url ? route(url.pathname) : undefined;
    }
  }
  if (typeof metadata.url === "string") {
    metadata.url = networkUrl(metadata.url);
    return metadata.url !== null;
  }
  return true;
}

/** Both SDKs use the same build stamp and stage. Neither may block rendering. */
export function initErrorReporter(route: RouteTemplate): void {
  if (started || import.meta.env.MODE === "test") return;

  const apiKey = import.meta.env.VITE_BUGSNAG_API_KEY;
  if (!apiKey) {
    if (import.meta.env.DEV) {
      console.info(
        "VITE_BUGSNAG_API_KEY not configured - error tracking disabled",
      );
    }
    return;
  }

  const config = {
    apiKey,
    releaseStage: import.meta.env.MODE,
    appVersion: APP_VERSION,
  };
  try {
    Bugsnag.start({
      ...config,
      collectUserIp: false,
      trackInlineScripts: false,
      // Automatic click and console breadcrumbs can contain contact names or messages.
      enabledBreadcrumbTypes: ["navigation", "request", "error"],
      redactedKeys: [
        /^(authorization|cookie|set-cookie|x-csrf-token|password|credential|otp|code|invitation|search|filters?|email|phone|message|text|name|body|payload)$/i,
        /(?:token|secret|api_?key|jid)$/i,
      ],
      onError: (event: Event) => {
        if (event.errors.some((error) => isChunkLoadError(error.errorMessage)))
          return false;
        const page = route(window.location.pathname);
        event.context = page;
        event.request = { url: window.location.origin + page };
        event.setUser(event.getUser()?.id);
        // The SDK includes raw rejected objects and non-Error causes in metadata.
        for (const section of [
          "window onerror",
          "unhandledrejection handler",
          "error cause",
          "notify()",
        ]) {
          event.clearMetadata(section);
        }
        for (const error of event.errors) {
          // Objects rejected by promises can supply an arbitrary name.
          if (
            !/^(?:TypeError|RangeError|ReferenceError|SyntaxError|URIError|AggregateError|AbortError|AppError|AxiosError|DOMException|NetworkError|QuotaExceededError)$/.test(
              error.errorClass,
            )
          ) {
            error.errorClass = "Error";
          }
          error.errorMessage = "Application error";
        }
        return true;
      },
      onBreadcrumb: (breadcrumb) => cleanBreadcrumb(breadcrumb.metadata, route),
    });
    started = true;
    BugsnagPerformance.start({
      ...config,
      sendPageAttributes: { referrer: false, title: false, url: false },
      routingProvider: new DefaultRoutingProvider((url) => route(url.pathname)),
      networkRequestCallback: (info) => {
        const url = info.url && networkUrl(info.url);
        return url ? { ...info, url } : null;
      },
    });
  } catch {
    // A failed performance startup must not disable an active error reporter.
    if (import.meta.env.DEV)
      console.warn("Could not initialize all monitoring services");
  }
}

export const errorReporter = {
  notify(error: Error, onError?: (event: ErrorReportEvent) => void): void {
    if (!started) return;
    try {
      Bugsnag.notify(error, (event) => {
        onError?.(event);
        return true;
      });
    } catch {
      // A reporter failure must not take down the React fallback.
    }
  },
};

export function reportRenderError(
  error: Error,
  componentStack?: string | null,
): void {
  errorReporter.notify(error, (event) => {
    event.severity = "error";
    event.unhandled = true;
    // Keep component names without file URLs, query strings or React props.
    const components = componentStack
      ?.match(/^\s*at [\w$.]+/gm)
      ?.map((frame) => frame.trim());
    if (components?.length)
      event.addMetadata("react", { componentStack: components.join("\n") });
  });
}

export function stripBreadcrumbUrls(metadata: Record<string, unknown>) {
  for (const field of ["url", "from", "to"]) {
    const url = metadata[field];
    if (url instanceof URL) metadata[field] = url.origin + url.pathname;
    else if (typeof url === "string") metadata[field] = stripQueryString(url);
    else delete metadata[field];
  }
}

export function stripQueryString(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    return url.origin + url.pathname;
  } catch {
    const queryIndex = rawUrl.search(/[?#]/);
    return queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
  }
}
