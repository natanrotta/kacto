import {
  canReadFeatureOptions,
  effectiveFeatures,
  isFeatureActive,
} from "@kacto/shared-types";
import type { bulk_operation, Prisma } from "@generated/prisma/client";

export async function allowed(
  prisma: Prisma.TransactionClient,
  row: Pick<
    bulk_operation,
    "user_id" | "agent_id" | "token_id" | "kind" | "action" | "account_id"
  > &
    Partial<Pick<bulk_operation, "ai_action_id" | "requires_tags">>,
): Promise<boolean> {
  const { account_id, user_id, agent_id, token_id } = row;
  const feature = row.kind === "deal" ? "PIPELINE" : "CONTACTS";
  const needsContacts = row.action === "import" && row.kind === "deal";
  const tags = row.action === "tag" || row.action === "untag";
  if (user_id) {
    const m = await prisma.account_membership.findFirst({
      where: {
        user_id,
        account_id,
        deleted_at: null,
        user: { deleted_at: null, status: "ACTIVE" },
        account: { deleted_at: null },
      },
      select: {
        role: true,
        features: { select: { key: true } },
        account: { select: { features: { select: { key: true } } } },
      },
    });
    if (!m || (row.action === "delete" && m.role !== "ADMIN")) return false;
    const access = {
      account: m.account.features.map((f) => f.key),
      membership: m.features.map((f) => f.key),
      role: m.role,
    };
    const keys = effectiveFeatures(access);
    return (
      keys.includes(feature) &&
      (!row.requires_tags || keys.includes("TAGS")) &&
      (row.action !== "import" ||
        row.kind !== "contact" ||
        keys.includes("CONTACT_IMPORTS")) &&
      (row.action !== "import" ||
        row.kind !== "deal" ||
        keys.includes("CONTACTS")) &&
      (!tags || keys.includes("TAGS") || canReadFeatureOptions(access, "TAGS"))
    );
  }
  if (row.action === "delete") return false;
  const account = await prisma.account.findFirst({
    where: { id: account_id, deleted_at: null },
    select: { features: { select: { key: true } } },
  });
  const keys = account?.features.map((f) => f.key) ?? [];
  if (
    !isFeatureActive(keys, feature) ||
    ((tags || row.requires_tags) && !keys.includes("TAGS")) ||
    (needsContacts && !keys.includes("CONTACTS")) ||
    (row.kind === "contact" &&
      row.action === "import" &&
      !isFeatureActive(keys, "CONTACT_IMPORTS"))
  )
    return false;
  if (agent_id) {
    if (
      !isFeatureActive(keys, "MCP") ||
      !keys.includes("AI_ACTIONS") ||
      !row.ai_action_id
    )
      return false;
    const action = await prisma.ai_action.findFirst({
      where: {
        account_id,
        agent_id,
        id: row.ai_action_id,
        status: { in: ["EXECUTING", "EXECUTED", "APPROVED"] },
        agent: { active: true, deleted_at: null },
      },
      select: { token_id: true },
    });
    if (!action?.token_id) return false;
    const fixed = await prisma.api_token.findFirst({
      where: { id: action.token_id, account_id, revoked_at: null },
      select: { agent_access: true, agent_ids: true },
    });
    if (fixed)
      return fixed.agent_access === "ALL" || fixed.agent_ids.includes(agent_id);
    const grant = await prisma.oauth_grant.findFirst({
      where: { id: action.token_id, account_id, agent_id, revoked_at: null },
      select: { user_id: true },
    });
    if (!grant) return false;
    const membership = await prisma.account_membership.findFirst({
      where: {
        user_id: grant.user_id,
        account_id,
        deleted_at: null,
        user: { deleted_at: null, status: "ACTIVE" },
      },
      select: { role: true, features: { select: { key: true } } },
    });
    if (!membership) return false;
    const granted = effectiveFeatures({
      account: keys,
      membership: membership.features.map((f) => f.key),
      role: membership.role,
    });
    return (
      granted.includes("MCP") &&
      granted.includes("AI_ACTIONS") &&
      (await allowed(prisma, {
        ...row,
        user_id: grant.user_id,
        agent_id: null,
      }))
    );
  }
  return (
    !!token_id &&
    isFeatureActive(keys, "PUBLIC_API") &&
    !!(await prisma.api_token.count({
      where: { account_id, id: token_id, revoked_at: null },
    }))
  );
}
