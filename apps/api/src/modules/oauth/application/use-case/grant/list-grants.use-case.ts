import { createdPage, type PageQuery } from "@shared/util/created-page";
import { inject, injectable } from "tsyringe";
import type { CursorPage, OAuthGrantDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IAgentsRepository } from "@modules/ai-actions/domain/repository/agents-repository.interface";
import type { IOAuthGrantsRepository } from "@modules/oauth/domain/repository/oauth-grants-repository.interface";

/** The authorizations of the account that are in use, each with the client
 *  that got it and the agent it connects as, a deleted agent included: its
 *  authorization does nothing, and is still there to be revoked. */
@injectable()
export class ListGrantsUseCase {
  constructor(
    @inject(DI_TOKENS.OAuthGrantsRepository)
    private readonly grants: IOAuthGrantsRepository,
    @inject(DI_TOKENS.AgentsRepository)
    private readonly agents: IAgentsRepository,
  ) {}

  async execute(
    accountId: string,
    query: PageQuery = {},
  ): Promise<CursorPage<OAuthGrantDTO>> {
    const page = createdPage("grants", accountId, query);
    const rows = await this.grants.list(accountId, page.window);
    const grants = rows.slice(0, page.limit);
    if (!grants.length) return page.result<OAuthGrantDTO>([], false);
    const agents = await this.agents.findManyByIds(accountId, [
      ...new Set(grants.map((grant) => grant.agentId)),
    ]);
    const byId = new Map(agents.map((agent) => [agent.id, agent]));
    return page.result(
      grants.map((grant) => grant.toJSON(byId.get(grant.agentId) ?? null)),
      rows.length > page.limit,
    );
  }
}
