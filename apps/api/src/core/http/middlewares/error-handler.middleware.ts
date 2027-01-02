import { operationContext } from "../../operation-context";
import { classifyOperation } from "../operation-metrics";
import { registeredRoute } from "../registered-route";
import { Request, Response, NextFunction } from "express";
import type { ApiErrorResponse } from "@kacto/shared-types";
import {
  AppError,
  BadRequestError,
  ErrorCodes,
  DatabaseUnavailableError,
  ServiceUnavailableError,
} from "@shared/error";
import { i18n } from "@shared/i18n";
import { env } from "../../config";
import {
  errorReporter,
  type ErrorReportEvent,
} from "../../service/error-reporter";
import { logger } from "../logger";

// 4xx codes that are operationally interesting enough to report (as warnings)
// even though they are client errors — auth failures and rate-limit hits.
const OPERATIONAL_REPORTED_STATUS_CODES = new Set([401, 403, 429]);

function translateError(
  code: string,
  locale: string,
  fallback: string,
): string {
  const key = `errors:${code}`;
  const translated = i18n.t(key, { lng: locale });
  return translated !== key ? translated : fallback;
}

/** The JSON parser quotes the body in its message, which would take a piece of
 *  it to the log and to the error reporter. */
const withoutBody = (err: unknown): unknown =>
  err instanceof SyntaxError &&
  "type" in err &&
  err.type === "entity.parse.failed"
    ? new BadRequestError("The body is not valid JSON")
    : err;

export function errorHandlerMiddleware(
  raised: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const err =
    raised instanceof DatabaseUnavailableError
      ? new ServiceUnavailableError("Database unavailable", { retryAfter: 2 })
      : withoutBody(raised);
  const isProduction = env.NODE_ENV === "production";
  const locale = req.locale || "pt-BR";
  const log = req.log || logger;

  // Nested routers can share the same "/:id" template. Use the same bounded
  // labels and server-generated ID as the HTTP operation log. Never copy the
  // original URL or an inbound request ID into a report.
  const source = operationContext.getStore();
  const request = {
    ...classifyOperation(req.originalUrl.split("?", 1)[0] ?? ""),
    ...(source && "requestId" in source ? { requestId: source.requestId } : {}),
    url: registeredRoute(req),
    method: req.method,
  };

  if (err instanceof AppError) {
    const retryAfter = (err.details as { retryAfter?: unknown } | undefined)
      ?.retryAfter;
    if (
      (err.statusCode === 429 || err.statusCode === 503) &&
      typeof retryAfter === "number" &&
      Number.isFinite(retryAfter) &&
      retryAfter > 0
    ) {
      res.setHeader("Retry-After", String(Math.ceil(retryAfter)));
    }
    const errorContext = {
      errorCode: err.code,
      statusCode: err.statusCode,
      ...request,
    };

    const reportMetadata = (
      event: ErrorReportEvent,
      severity: "error" | "warning",
    ) => {
      event.severity = severity;
      event.addMetadata("error", {
        errorCode: err.code,
        statusCode: String(err.statusCode),
      });
      event.addMetadata("request", request);
    };

    if (err.statusCode >= 500) {
      log.error(errorContext, "Request failed");
      errorReporter.notify(err, (event) => reportMetadata(event, "error"));
    } else {
      log.warn(errorContext, "Request failed");
      if (OPERATIONAL_REPORTED_STATUS_CODES.has(err.statusCode)) {
        errorReporter.notify(err, (event) => reportMetadata(event, "warning"));
      }
    }

    const translatedMessage = translateError(err.code, locale, err.message);

    res.status(err.statusCode).json({
      ok: false,
      error: {
        ...err.toJSON(),
        message: translatedMessage,
      },
    } satisfies ApiErrorResponse);
    return;
  }

  log.error(
    { ...request, errorCode: ErrorCodes.GENERIC_ERROR, statusCode: 500 },
    "Unhandled error",
  );

  // Do not pass a thrown string/object to the SDK. It would attach the
  // original value as metadata, which can include arbitrary request data.
  const failure =
    err instanceof Error ? err : new Error("A non-error was thrown");
  void errorReporter.notify(failure, (event) => {
    event.severity = "error";
    event.unhandled = true;
    event.addMetadata("error", {
      errorCode: ErrorCodes.GENERIC_ERROR,
      statusCode: "500",
    });
    event.addMetadata("request", request);
  });

  res.status(500).json({
    ok: false,
    error: {
      message: translateError(
        ErrorCodes.GENERIC_ERROR,
        locale,
        "Internal server error",
      ),
      code: ErrorCodes.GENERIC_ERROR,
      ...(!isProduction &&
        err instanceof Error && { debug: { stack: err.stack } }),
    },
  } satisfies ApiErrorResponse);
}
