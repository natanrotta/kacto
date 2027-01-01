import { env } from "../../config";

/** Everything under it belongs to the admin panel (`apps/admin`). */
export const isAdminPath = (path: string): boolean =>
  /^\/api\/admin(?:\/|$)/i.test(path);

/** The one origin `/api/admin` answers to. */
export const adminOrigin = (): string =>
  new URL(
    env.ADMIN_ORIGIN ??
      (["production", "staging"].includes(env.NODE_ENV)
        ? "https://adm.kacto.digital"
        : "http://localhost:4002"),
  ).origin;
