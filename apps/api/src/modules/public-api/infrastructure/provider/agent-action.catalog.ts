import { allowed } from "@core/database/bulk-permission";
import { ForbiddenError } from "@shared/error";
import { runApprovedAction } from "@modules/public-api/infrastructure/provider/mcp-runtime";
import { prisma } from "@core/database/prisma/prisma-client";
import { allowsTool } from "../../application/service/tool-features";
import { container, injectable } from "tsyringe";
import { PLATFORM_FEATURES } from "@kacto/shared-types";
import { ContextService } from "../../application/service/context.service";
import type {
  ApprovedActionCall,
  IAgentActionCatalog,
} from "@modules/ai-actions/domain/provider/agent-action-catalog.interface";
import { AGENT_ACTIONS } from "@modules/public-api/infrastructure/provider/agent-actions";

/** The catalog of Ações da IA, over the actions the MCP serves. */
@injectable()
export class AgentActionCatalog implements IAgentActionCatalog {
  async runApproved(call: ApprovedActionCall): Promise<unknown> {
    const features = await prisma.account_feature.findMany({
      where: { account_id: call.accountId, account: { deleted_at: null } },
      select: { key: true },
    });
    let keys = features.map((f) => f.key);
    if (call.kind === "create_field_template") {
      const check = (kind: string) =>
        allowed(prisma, {
          kind,
          action: "template",
          user_id: null,
          token_id: null,
          account_id: call.accountId,
          agent_id: call.agentId,
          ai_action_id: call.origin.aiActionId ?? null,
        });
      const [contacts, deals] = await Promise.all([
        check("contact"),
        check("deal"),
      ]);
      if (!contacts && !deals) throw new ForbiddenError();
      keys = keys.filter(
        (key) =>
          (contacts || key !== "CONTACTS") && (deals || key !== "PIPELINE"),
      );
    }
    return runApprovedAction(
      AGENT_ACTIONS.filter((a) => allowsTool(keys, a.name, false)),
      { ...call, modules: keys },
      (condition) =>
        container.resolve(ContextService).check(condition, {
          access: {
            accountId: call.accountId,
            tokenId: "",
            agentAccess: "selected",
            agentIds: [call.agentId],
            features: PLATFORM_FEATURES.filter((key) => keys.includes(key)),
          },
          agent: { id: call.agentId },
        }),
    );
  }
}
