/**
 * The OAuth authorizations of the account: who connected to the MCP server
 * without a pasted token, and the consent that lets them. The wire contract is
 * declared once in `@kacto/shared-types`.
 */
import type {
  OAuthAuthorizationParamsDTO,
  OAuthConsentAgentDTO,
  OAuthConsentDecisionRequestDTO,
  OAuthConsentDecisionResponseDTO,
  OAuthConsentPreviewDTO,
  OAuthGrantDTO,
} from "@kacto/shared-types";

export type OAuthAuthorizationParams = OAuthAuthorizationParamsDTO;
export type OAuthConsentPreview = OAuthConsentPreviewDTO;
export type OAuthConsentAgent = OAuthConsentAgentDTO;
export type OAuthConsentDecisionInput = OAuthConsentDecisionRequestDTO;
export type OAuthConsentDecisionResult = OAuthConsentDecisionResponseDTO;
/** One authorization in use: an application connected as one agent. */
export type OAuthGrant = OAuthGrantDTO;
