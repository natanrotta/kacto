import { prisma } from "@core/database/prisma/prisma-client";
import { channelsFor, type OperationOption } from "@kacto/shared-types";
import { likeLiteral } from "@shared/util/search-terms";
import type {
  OperationAccess,
  OperationSelection,
  OperationOptions,
} from "@modules/ai-actions/domain/repository/operation-repository.interface";

const pick = { id: true, name: true } as const;
const orderBy = { id: "asc" } as const;

// Either hydrate explicit foreign keys (up to 200 rules), or query a single
// picker. Older editors request bounded windows for every picker.
export async function optionsFor(
  { accountId, features, userId }: OperationAccess,
  selection: OperationSelection,
): Promise<OperationOptions> {
  const requested = (...fields: OperationOption[]) => {
    if ("legacy" in selection)
      return { take: selection.take, where: { account_id: accountId } };
    if ("ids" in selection) {
      const ids = [
        ...new Set(fields.flatMap((field) => selection.ids[field] ?? [])),
      ];
      return ids.length
        ? {
            take: ids.length,
            where: { account_id: accountId, id: { in: ids } },
          }
        : null;
    }
    if (!fields.includes(selection.field)) return null;
    const { after, search, excludeId, pipelineId, take } = selection;
    return {
      take,
      where: {
        account_id: accountId,
        id: {
          ...(after && { gt: after }),
          ...(excludeId && { not: excludeId }),
        },
        ...(search && {
          name: { contains: likeLiteral(search), mode: "insensitive" as const },
        }),
        ...(pipelineId &&
          fields.includes("stageId") && { pipeline_id: pipelineId }),
      },
    };
  };
  const canPipeline = features.includes("PIPELINE");
  const agent = requested("agentId", "authorAgentId", "transferFrom");
  const device = features.includes("INBOX") && requested("deviceId");
  const pipeline = canPipeline && requested("pipelineId");
  const stage = canPipeline && requested("stageId", "fromStageId");
  const campaign =
    features.includes("EMAIL_MARKETING") && requested("campaignId");
  const webhook =
    canPipeline &&
    features.includes("PIPELINE_WEBHOOKS") &&
    requested("webhookId");
  const token = userId && requested("tokens");
  const [agentId, deviceId, pipelineId, stages, campaignId, webhookId, tokens] =
    await Promise.all([
      agent
        ? prisma.agent.findMany({
            where: { ...agent.where, deleted_at: null },
            take: agent.take,
            select: pick,
            orderBy,
          })
        : [],
      device
        ? prisma.device.findMany({
            where: {
              ...device.where,
              deleted_at: null,
              type: { in: channelsFor(features) },
            },
            take: device.take,
            select: { ...pick, type: true },
            orderBy,
          })
        : [],
      pipeline
        ? prisma.pipeline.findMany({
            where: { ...pipeline.where, deleted_at: null },
            take: pipeline.take,
            select: pick,
            orderBy,
          })
        : [],
      stage
        ? prisma.pipeline_stage.findMany({
            where: {
              ...stage.where,
              deleted_at: null,
              pipeline: { deleted_at: null },
            },
            take: stage.take,
            select: { ...pick, pipeline_id: true },
            orderBy,
          })
        : [],
      campaign
        ? prisma.email_campaign.findMany({
            where: campaign.where,
            take: campaign.take,
            select: pick,
            orderBy,
          })
        : [],
      webhook
        ? prisma.pipeline_webhook.findMany({
            where: { ...webhook.where, pipeline: { deleted_at: null } },
            take: webhook.take,
            select: pick,
            orderBy,
          })
        : [],
      token
        ? prisma.api_token.findMany({
            where: { ...token.where, revoked_at: null, agent_access: "ALL" },
            take: token.take,
            select: pick,
            orderBy,
          })
        : [],
    ]);
  const stageId = stages.map(({ pipeline_id, ...item }) => ({
    ...item,
    pipelineId: pipeline_id,
  }));
  return {
    agentId,
    authorAgentId: agentId,
    transferFrom: agentId,
    deviceId,
    pipelineId,
    stageId,
    fromStageId: stageId,
    campaignId,
    webhookId,
    tokens,
  };
}
