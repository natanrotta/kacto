import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { API_BASE, verificationPath, retrySeconds } from "./apiUrl";
import { ErrorCodes, type ApiErrorResponse } from "@kacto/shared-types";
import i18n from "@/shared/i18n";
import { AppError } from "@/core/errors/AppError";
import { STORAGE_KEYS } from "@/shared/constants/storageKeys";
import { clearSessionScopedStorage } from "@/core/security/sessionStorageCleanup";

// Per-request opt-out from the global session-expired redirect. The silent
// `/auth/me` session probe (AuthContext boot + refreshUser) sets this flag: a
// 401 there only means "not signed in", so getCurrentUser maps it to a null
// user and the route guards own any redirect. Without it, an unauthenticated
// visitor on a PUBLIC page (/register, /forgot-password) gets bounced
// to /sign-in by clearAuthAndRedirect.
declare module "axios" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any
  interface AxiosRequestConfig<D = any> {
    skipSessionExpiredRedirect?: boolean;
    sessionGeneration?: number;
  }
}

const CSRF_COOKIE = "kacto_csrf";

/** Double-submit CSRF cookie reader (`kacto_csrf` → `X-CSRF-Token`). */
function getCsrfToken(): string | null {
  const match =
    document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`)) ??
    document.cookie.match(/(?:^|; )pingo_csrf=([^;]*)/);
  try {
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export const httpClient = axios.create({
  baseURL: API_BASE,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

let accountId: string | undefined;
let generation = 0;
function assertCurrent(config?: InternalAxiosRequestConfig) {
  if (
    config?.sessionGeneration !== undefined &&
    config.sessionGeneration !== generation
  ) {
    throw new axios.CanceledError("Session changed");
  }
}
export function setRequestAccount(id?: string) {
  if (id !== accountId || id === undefined) {
    generation++;
    refresh = null;
  }
  accountId = id;
}
httpClient.interceptors.request.use((config) => {
  assertCurrent(config);
  config.sessionGeneration = generation;
  // Only API-relative paths can receive cookies and session headers.
  if (config.baseURL !== API_BASE || !/^\/(?![\\/])/.test(config.url ?? "")) {
    throw new axios.CanceledError("Expected an API-relative path");
  }
  if (accountId && !config.headers["X-Account-Id"])
    config.headers["X-Account-Id"] = accountId;
  // The session JWT rides the httpOnly `kacto_at` cookie (sent automatically
  // because `withCredentials` is true) — it is never read from JS. The only
  // Bearer we still attach is the scoped `email:verify` token during signup,
  // and ONLY on its own routes, so it can't shadow the session cookie elsewhere
  // (the API reads the Bearer header before the cookie).
  if (verificationPath(config.url)) {
    const emailVerifyToken = sessionStorage.getItem(
      STORAGE_KEYS.emailVerifyToken,
    );
    if (emailVerifyToken) {
      config.headers.Authorization = `Bearer ${emailVerifyToken}`;
    }
  }

  // Preserve the confirmation key when the session interceptor replays a request.
  if (
    config.method === "post" &&
    /^\/(?:contacts\/bulk|pipeline\/pipelines\/[^/]+\/deals\/(?:bulk|import)|custom-fields\/templates\/[^/]+\/(?:contacts|deals))$/.test(
      config.url ?? "",
    ) &&
    !config.headers["Idempotency-Key"]
  )
    config.headers["Idempotency-Key"] = crypto.randomUUID();

  // Attach CSRF token for state-changing requests
  const csrf = getCsrfToken();
  if (csrf) {
    config.headers["X-CSRF-Token"] = csrf;
  }

  const language =
    localStorage.getItem(STORAGE_KEYS.language) ||
    navigator.language ||
    "pt-BR";
  config.headers["Accept-Language"] = language;

  if (config.data instanceof FormData) {
    delete config.headers["Content-Type"];
  }
  return config;
});

let refresh: Promise<void> | null = null;

async function renewSession(start: number): Promise<void> {
  const csrf = getCsrfToken();
  try {
    await axios.post(
      `${httpClient.defaults.baseURL}/auth/refresh`,
      {},
      {
        timeout: 15_000,
        headers: {
          "Content-Type": "application/json",
          ...(csrf && { "X-CSRF-Token": csrf }),
        },
        withCredentials: true,
      },
    );
  } catch (error) {
    if (start !== generation) throw new axios.CanceledError("Session changed");
    const response = axios.isAxiosError(error) ? error.response : undefined;
    if (response?.status === 401) {
      clearAuthAndRedirect();
      throw new AppError(
        i18n.t("errors.sessionExpiredLogin", { ns: "common" }),
        ErrorCodes.AUTH_TOKEN_EXPIRED,
        401,
      );
    }
    throw new AppError(
      i18n.t("errors.networkError", { ns: "common" }),
      response?.status === 429 ? ErrorCodes.RATE_LIMIT : "NETWORK_ERROR",
      response?.status ?? 0,
      { retryAfter: retrySeconds(response?.headers["retry-after"]) },
    );
  }
}

function waitForRefresh(
  pending: Promise<void>,
  signal: InternalAxiosRequestConfig["signal"],
) {
  if (!signal) return pending;
  return new Promise<void>((resolve, reject) => {
    const cancel = () => reject(new axios.CanceledError());
    pending
      .then(resolve, reject)
      .finally(() => signal.removeEventListener?.("abort", cancel));
    if (signal.aborted) cancel();
    else signal.addEventListener?.("abort", cancel);
  });
}

/**
 * Error codes that mean the APP's access token itself is expired/invalid — the
 * only 401s that should trigger a silent refresh (and logout on failure). A 401
 * carrying any OTHER code is a domain failure on a valid session (e.g. a wrong
 * password on a sensitive action → `INVALID_CREDENTIALS`); refreshing/logging
 * out on those is a bug — the user must stay logged in and see the error inline.
 */
const SESSION_REFRESH_CODES = new Set<string>([
  ErrorCodes.AUTH_TOKEN_EXPIRED,
  ErrorCodes.AUTH_TOKEN_INVALID,
  ErrorCodes.AUTH_TOKEN_REVOKED,
  ErrorCodes.AUTH_NO_TOKEN,
]);

/** A request for a file gets its error as a file too. */
async function readErrorBody(data: unknown): Promise<unknown> {
  if (!(data instanceof Blob)) return data;
  try {
    return JSON.parse(await data.text());
  } catch {
    return undefined;
  }
}

let onAuthExpired: (() => void) | null = null;

export function setAuthExpiredHandler(handler: () => void) {
  onAuthExpired = handler;
  return () => {
    if (onAuthExpired === handler) onAuthExpired = null;
  };
}

function clearAuthAndRedirect() {
  // The session lives in the httpOnly access cookie, which the server clears on
  // sign-out / refresh failure — JS can't touch it. Here we only drop the
  // session-scoped browser data (scoped verify token, sandbox recents, ...).
  clearSessionScopedStorage();

  if (onAuthExpired) {
    onAuthExpired();
  } else {
    const isAuthRoute = window.location.pathname.includes("/sign-in");
    if (!isAuthRoute) {
      window.location.href = "/sign-in";
    }
  }
}

httpClient.interceptors.response.use(
  (response) => {
    assertCurrent(response.config);
    const body = response.data;
    if (
      body &&
      typeof body === "object" &&
      "ok" in body &&
      body.ok &&
      "data" in body
    ) {
      return body.data;
    }
    return body;
  },
  async (error: AxiosError) => {
    // An aborted request (a cancelled query) is not a network failure.
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }
    if (!axios.isAxiosError(error) || !error.response) {
      return Promise.reject(
        new AppError(
          i18n.t("errors.networkError", { ns: "common" }),
          "NETWORK_ERROR",
          0,
        ),
      );
    }

    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };
    assertCurrent(originalRequest);
    const { status } = error.response;
    // Every API error body is the shared envelope; a proxy/CDN error page may
    // not be, hence the optional chaining on `apiError` below.
    const errorBody = await readErrorBody(error.response.data);
    assertCurrent(originalRequest);
    const apiError = (errorBody as Partial<ApiErrorResponse> | undefined)
      ?.error;

    // Only an APP-token 401 (expired/invalid JWT) should attempt refresh/logout.
    // A domain 401 (e.g. wrong password on a sensitive action) must
    // NOT log the user out — it falls through to the generic AppError reject so
    // the caller can show the error inline.
    // A proxy's generic 401 is insufficient evidence that a write was
    // rejected before execution. Only replay it for explicit auth failures.
    const isAppTokenExpiry = apiError?.code
      ? SESSION_REFRESH_CODES.has(apiError.code)
      : ["get", "head", "options"].includes(originalRequest.method ?? "get");

    if (status === 401 && !originalRequest._retry && isAppTokenExpiry) {
      // A flagged silent session probe (the `/auth/me` call in getCurrentUser)
      // must never trigger the session-expired machinery — no refresh attempt,
      // no clearAuthAndRedirect. A 401 here just means "not signed in"; the
      // caller maps the rejection to a null user and the route guards
      // (ProtectedRoute) own any redirect. This keeps unauthenticated visitors
      // on public pages (/register, /forgot-password) from being
      // bounced to /sign-in by the boot probe.
      if (originalRequest.skipSessionExpiredRedirect) {
        return Promise.reject(
          new AppError(
            apiError?.message ||
              i18n.t("errors.sessionExpired", { ns: "common" }),
            apiError?.code || ErrorCodes.AUTH_TOKEN_EXPIRED,
            401,
          ),
        );
      }

      // The e-mail-verification endpoints are authenticated by a short-lived
      // scoped token (not a refresh-backed session). Their 401 codes ARE in
      // SESSION_REFRESH_CODES, so without this early return they'd hit the
      // `/auth/` branch below and wipe auth + redirect to /sign-in. Instead,
      // let the /verify-email page surface the error (and offer "back to sign
      // up") — don't clear auth, don't attempt a refresh.
      const isEmailVerification = verificationPath(originalRequest.url);
      if (isEmailVerification) {
        return Promise.reject(
          new AppError(
            apiError?.message ||
              i18n.t("errors.sessionExpired", { ns: "common" }),
            apiError?.code || ErrorCodes.AUTH_TOKEN_EXPIRED,
            401,
          ),
        );
      }

      // Auth routes should not attempt refresh
      if (originalRequest.url?.startsWith("/auth/")) {
        clearAuthAndRedirect();
        return Promise.reject(
          new AppError(
            apiError?.message ||
              i18n.t("errors.sessionExpired", { ns: "common" }),
            apiError?.code || ErrorCodes.AUTH_TOKEN_EXPIRED,
            401,
          ),
        );
      }

      originalRequest._retry = true;
      if (!refresh) {
        const started = generation;
        refresh = renewSession(started).finally(() => {
          if (generation === started) refresh = null;
        });
      }
      await waitForRefresh(refresh, originalRequest.signal);
      assertCurrent(originalRequest);
      if (originalRequest.headers["X-Account-Id"] !== accountId) {
        throw new axios.CanceledError("Account changed during refresh");
      }
      return httpClient(originalRequest);
    }

    if (status === 429) {
      const retryAfter = error.response.headers["retry-after"];
      const message =
        apiError?.message || i18n.t("errors.rateLimited", { ns: "common" });
      const code = apiError?.code || ErrorCodes.RATE_LIMIT;
      return Promise.reject(
        new AppError(message, code, 429, {
          retryAfter: retrySeconds(retryAfter),
        }),
      );
    }

    const message =
      apiError?.message || i18n.t("errors.unexpectedError", { ns: "common" });
    const code = apiError?.code || "UNKNOWN_ERROR";
    const details = apiError?.details;

    return Promise.reject(new AppError(message, code, status, details));
  },
);
