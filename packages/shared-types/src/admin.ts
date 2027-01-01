import type { NumberedPage } from "./pagination.js";
import type { SiteLeadSource } from "./site-lead.js";

/** The internal admin panel (`apps/admin`), under `/api/admin`. */
export interface AdminUserDTO {
  id: string;
  name: string;
  email: string;
  isSupport: boolean;
}

/** POST /api/admin/auth/google and /pin/resend: the PIN went to the e-mail. */
export interface SupportChallengeDTO {
  challengeId: string;
  maskedEmail: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

/**
 * POST /api/admin/auth/pin/verify and GET /api/admin/auth/me. The session
 * token itself only travels in the HttpOnly cookie; `csrfToken` is the nonce
 * every write sends back in `X-CSRF-Token`.
 */
export interface AdminSessionDTO {
  csrfToken: string;
  expiresAt: string;
  user: AdminUserDTO;
}

export const ADMIN_SEARCH_MAX_LENGTH = 200;

/** POST /api/admin/site-leads/search. A body, so no personal data is in a URL. */
export interface AdminSiteLeadSearchDTO {
  page?: number;
  limit?: number;
  search?: string;
}

export interface AdminSiteLeadDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  source: SiteLeadSource;
  utm: Record<string, string> | null;
  createdAt: string;
}

export type AdminSiteLeadPage = NumberedPage<AdminSiteLeadDTO>;
