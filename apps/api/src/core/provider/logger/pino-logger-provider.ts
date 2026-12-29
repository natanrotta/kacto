import { logMetadata } from "./log-metadata";
import { injectable } from "tsyringe";
import { ILoggerProvider } from "@shared/provider";
import { logger } from "@core/http/logger";
import { errorReporter } from "@core/service/error-reporter";

@injectable()
export class PinoLoggerProvider implements ILoggerProvider {
  info(context: Record<string, unknown>, message: string): void {
    const metadata = logMetadata(context);
    logger.info(metadata, message);
    errorReporter.leaveBreadcrumb(message, { level: "info", ...metadata });
  }

  warn(context: Record<string, unknown>, message: string): void {
    const metadata = logMetadata(context);
    logger.warn(metadata, message);
    errorReporter.leaveBreadcrumb(message, { level: "warning", ...metadata });
  }

  error(context: Record<string, unknown>, message: string): void {
    const metadata = logMetadata(context);
    logger.error(metadata, message);
    errorReporter.leaveBreadcrumb(message, { level: "error", ...metadata });
  }

  debug(context: Record<string, unknown>, message: string): void {
    const metadata = logMetadata(context);
    logger.debug(metadata, message);
    errorReporter.leaveBreadcrumb(message, { level: "debug", ...metadata });
  }
}
