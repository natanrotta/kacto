/** Express sets route.path from the server definition, even for dynamic URLs.
 * Unmatched URLs and failures before routing have no trusted template. */
export function registeredRoute(req: object): string {
  const path = (req as { route?: { path?: unknown } }).route?.path;
  return typeof path === "string" ? path : "[unmatched]";
}
