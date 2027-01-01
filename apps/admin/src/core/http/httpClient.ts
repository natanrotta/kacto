import axios, { type AxiosError } from "axios";
import { ErrorCodes } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";

/**
 * The session lives in an HttpOnly cookie the page never reads. What the page
 * holds is the session nonce, in memory only: it is sent back in
 * `X-CSRF-Token` and recovered from `/admin/auth/me` after a reload.
 */
let nonce: string | null = null;

export function setSessionNonce(value: string | null): void {
  nonce = value;
}

let onAuthExpired: (() => void) | null = null;

export function setAuthExpiredHandler(handler: (() => void) | null): void {
  onAuthExpired = handler;
}

export const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

httpClient.interceptors.request.use((config) => {
  // Only this API ever receives the cookie and the nonce.
  if (/^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(config.url ?? ""))
    throw new AppError("Absolute URLs are not allowed", "INVALID_URL", 0);
  if (nonce) config.headers["X-CSRF-Token"] = nonce;
  config.headers["Accept-Language"] = "pt-BR";
  return config;
});

const ENDS_SESSION: string[] = [
  ErrorCodes.AUTH_INSUFFICIENT_ROLE,
  ErrorCodes.CSRF_TOKEN_INVALID,
];

/** A refusal that means the session is over: there is no refresh. */
export function endsSession(error: {
  statusCode: number;
  code: string;
}): boolean {
  return error.statusCode === 401 || ENDS_SESSION.includes(error.code);
}

httpClient.interceptors.response.use(
  (response) => {
    const body = response.data;
    // Unwrap the `{ ok: true, data }` envelope so callers receive `data`.
    if (body && typeof body === "object" && body.ok === true && "data" in body)
      return body.data;
    return body;
  },
  (error: AxiosError) => {
    if (error instanceof AppError) return Promise.reject(error);
    if (!axios.isAxiosError(error) || !error.response)
      return Promise.reject(
        new AppError("Erro de conexão. Tente novamente.", "NETWORK_ERROR", 0),
      );

    const { status, data } = error.response;
    const apiError = (
      data as {
        error?: { message?: string; code?: string; details?: unknown };
      }
    )?.error;

    // There is no refresh: a 401 (or a lost role, or a refused nonce) on a
    // request of the current session means it is over. A response to an older
    // session, the session probe and the sign-in screen are left alone.
    if (
      nonce !== null &&
      error.config?.headers?.["X-CSRF-Token"] === nonce &&
      !error.config.url?.endsWith("/auth/me") &&
      endsSession({ statusCode: status, code: apiError?.code ?? "" }) &&
      !window.location.pathname.includes("/sign-in")
    ) {
      setSessionNonce(null);
      onAuthExpired?.();
    }

    return Promise.reject(
      new AppError(
        apiError?.message || "Ocorreu um erro inesperado.",
        apiError?.code || "UNKNOWN_ERROR",
        status,
        apiError?.details,
      ),
    );
  },
);
