// Keep diagnostics flat. Provider errors, payloads, headers and URLs may
// contain credentials, including under keys that did not exist at build time.
const labels =
  /^(?:surface|resource|outcome|requestId|userId|accountId|deviceId|jobId|tokenId|operationId|correlationId|traceId|errorCode|code|method|task|queue|service|releaseStage|level|status|kind|role|provider|event)$/;
export function logMetadata(input: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]) =>
        (key === "template" &&
          typeof value === "string" &&
          (value === "other" || /^\/[a-zA-Z0-9_:/.-]{0,127}$/.test(value))) ||
        (/^(?:status|delayMs|ageMs|activeAtStart|capacity|statusCode|responseTime|attempt|count|total|durationMs|sqlCalls|responseBytes|elapsedMs|sizeBytes|attachmentCount|retryAfter|batchSize|concurrency|port|failed|processed|skipped|sent|success|enabled)$/.test(
          key,
        ) &&
          (typeof value === "number" || typeof value === "boolean")) ||
        (labels.test(key) &&
          typeof value === "string" &&
          /^[a-zA-Z0-9_.:-]{1,96}$/.test(value)),
    ),
  );
}
