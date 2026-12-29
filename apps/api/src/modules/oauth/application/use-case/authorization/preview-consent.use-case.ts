import { agentBatches } from "@modules/ai-actions/application/service/agent-catalog";
import { inject, injectable } from "tsyringe";
import type { OAuthConsentPreviewDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IAgentsRepository } from "@modules/ai-actions/domain/repository/agents-repository.interface";
import type { AuthorizationParams } from "@modules/oauth/application/dto/oauth.dto";
import type { AuthorizationRequestService } from "@modules/oauth/application/service/authorization-request.service";

export interface PreviewConsentInput {
  accountId: string;
  params: AuthorizationParams;
}

/**
 * What the consent screen shows: who asks, where the user is sent back, and
 * the agents the connection may be. A request for an agent's own MCP URL can
 * only be that agent.
 */
@injectable()
export class PreviewConsentUseCase {
  constructor(
    @inject(DI_TOKENS.AuthorizationRequestService)
    private readonly requests: AuthorizationRequestService,
    @inject(DI_TOKENS.AgentsRepository)
    private readonly agents: IAgentsRepository,
  ) {}

  async execute({
    accountId,
    params,
  }: PreviewConsentInput): Promise<OAuthConsentPreviewDTO> {
    const { client, redirectUri, resource } =
      await this.requests.require(params);
    const agents: OAuthConsentPreviewDTO["agents"] = [];
    for await (const choices of agentBatches((window) =>
      this.agents.choices(accountId, window),
    )) {
      for (const { id, key, name, color, active } of choices)
        agents.push({ id, key, name, color, active });
    }
    return {
      client: client.summary(redirectUri),
      resource: resource.url,
      agents,
      requestedAgentKey: resource.agentKey,
      lockedAgentId:
        agents.find(({ key }) => key === resource.agentKey)?.id ?? null,
    };
  }
}
