import type { CursorPage } from "@pingo/shared-types";
import { pageHeaders } from "@/core/http/page";
import type { AccountBrandingDTO, McpReferenceDTO } from "@pingo/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type { AccountRepository } from "@/modules/account/domain/repositories/AccountRepository";
import type {
  ApiToken,
  CreateApiTokenInput,
  CreatedApiToken,
} from "@/modules/account/domain/entities/ApiToken";
import type {
  OAuthAuthorizationParams,
  OAuthConsentDecisionInput,
  OAuthConsentDecisionResult,
  OAuthConsentPreview,
  OAuthGrant,
} from "@/modules/account/domain/entities/OAuth";

export class HttpAccountRepository implements AccountRepository {
  getBranding(
    account: string,
    signal?: AbortSignal,
  ): Promise<AccountBrandingDTO> {
    return httpClient.get<never, AccountBrandingDTO>("/account/branding", {
      headers: { "X-Account-Id": account },
      signal,
    });
  }

  saveBranding(
    account: string,
    input: AccountBrandingDTO,
  ): Promise<AccountBrandingDTO> {
    return httpClient.put<AccountBrandingDTO, AccountBrandingDTO>(
      "/account/branding",
      input,
      {
        headers: { "X-Account-Id": account },
      },
    );
  }

  getMcpReference(signal?: AbortSignal): Promise<McpReferenceDTO> {
    return httpClient.get<never, McpReferenceDTO>("/developer/mcp", {
      signal,
    });
  }

  listApiTokens(
    signal?: AbortSignal,
    cursor?: string | null,
  ): Promise<CursorPage<ApiToken> | ApiToken[]> {
    return httpClient.get<never, CursorPage<ApiToken> | ApiToken[]>(
      "/account/api-tokens",
      { signal, headers: pageHeaders, params: cursor ? { cursor } : {} },
    );
  }

  createApiToken(input: CreateApiTokenInput): Promise<CreatedApiToken> {
    return httpClient.post<CreateApiTokenInput, CreatedApiToken>(
      "/account/api-tokens",
      input,
    );
  }

  revokeApiToken(id: string): Promise<void> {
    return httpClient.delete<never, void>(`/account/api-tokens/${id}`);
  }

  previewOAuthConsent(
    params: OAuthAuthorizationParams,
    signal?: AbortSignal,
  ): Promise<OAuthConsentPreview> {
    // A POST: the request never goes into a URL the API would log.
    return httpClient.post<
      { params: OAuthAuthorizationParams },
      OAuthConsentPreview
    >("/oauth/consent/preview", { params }, { signal });
  }

  decideOAuthConsent(
    input: OAuthConsentDecisionInput,
  ): Promise<OAuthConsentDecisionResult> {
    return httpClient.post<
      OAuthConsentDecisionInput,
      OAuthConsentDecisionResult
    >("/oauth/consent", input);
  }

  listOAuthGrants(
    signal?: AbortSignal,
    cursor?: string | null,
  ): Promise<CursorPage<OAuthGrant> | OAuthGrant[]> {
    return httpClient.get<never, CursorPage<OAuthGrant> | OAuthGrant[]>(
      "/oauth/grants",
      { signal, headers: pageHeaders, params: cursor ? { cursor } : {} },
    );
  }

  revokeOAuthGrant(id: string): Promise<void> {
    return httpClient.delete<never, void>(`/oauth/grants/${id}`);
  }

  async checkHealth(signal?: AbortSignal): Promise<void> {
    await httpClient.get<never, unknown>("/health", { signal });
  }
}
