import type { createWhatsAppTools } from "@modules/public-api/application/service/whatsapp-tools.service";
import { allowsTool, type overviewTools } from "./tool-features";
import { accountOverviewOutput } from "./agent-outputs";
import {
  devicesListGroupsOutput,
  devicesListOutput,
  templatesListOutput,
} from "./channel-outputs";
import { READS } from "@modules/public-api/application/service/tool-hints";

import type {
  AccountTemplateDTO,
  DeviceResponseDTO,
} from "@pingo/shared-types";
import { DescribeAgentsUseCase } from "@modules/ai-actions/application/use-case/agents";
import { ListTagsUseCase } from "@modules/contacts/application/use-case/tags";
import { ListDeviceGroupsUseCase } from "@modules/devices/application/use-case/devices";
import { ListPipelineGroupsUseCase } from "@modules/pipeline/application/use-case/groups";
import { GetPipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import {
  DeviceArgsSchema,
  NoArgsSchema,
  TemplatesListArgsSchema,
} from "@modules/public-api/application/dto/mcp-channels-tool.dto";
import { ListAccountTemplatesUseCase } from "@modules/whatsapp-official/application/use-case/templates";
import { readTool } from "./read-tool.builder";
import { cursorTool } from "./cursor-tool";
import { untrusted, untrustedPage } from "./tool-answer";
import { type WhatsAppTool } from "./whatsapp-tools.service";

/** The most of each list the overview carries: it is a map of the account,
 *  and each list has its own tool. */
const OVERVIEW_LIMIT = 50;

/** A device as an agent reads it: which one it is and whether it works. Its
 *  settings (webhook URLs, what signs them, tokens) stay out. */
export const deviceSummary = (device: DeviceResponseDTO) => ({
  deviceId: device.id,
  type: device.type,
  name: device.name,
  phone: device.identifier,
  status: device.status,
  statusReason: device.statusReason,
  statusChangedAt: device.statusChangedAt,
  ...(device.type === "WHATSAPP" && {
    lastConnectedAt: device.lastConnectedAt,
  }),
});

const templateSummary = (template: AccountTemplateDTO) => ({
  id: template.id,
  name: template.name,
  language: template.language,
  category: template.category,
  status: template.status,
  canSend: template.canSend,
});

const capped = <Item>(items: Item[]) => ({
  total: items.length,
  items: items.slice(0, OVERVIEW_LIMIT),
});
export function createChannelsTools(deps: {
  listPipelineGroups: () => ListPipelineGroupsUseCase;
  getPipeline: () => GetPipelineUseCase;
  listTags: () => ListTagsUseCase;
  listAccountTemplates: () => ListAccountTemplatesUseCase;
  describeAgents: () => DescribeAgentsUseCase;
  listDeviceGroups: () => ListDeviceGroupsUseCase;
  reachableDevices: ReturnType<typeof createWhatsAppTools>["reachableDevices"];
}) {
  const { reachableDevices } = deps;

  /** The account's pipelines by group, each with its stages in order. */
  async function pipelinesOf(accountId: string) {
    const { items: groups, meta } = await deps
      .listPipelineGroups()
      .execute(accountId);
    const ids = groups
      .flatMap(({ pipelines }) => pipelines.map(({ id }) => id))
      .slice(0, OVERVIEW_LIMIT);
    const stagesOf = await deps.getPipeline().stagesByPipeline(accountId, ids);
    return {
      items: groups.map((group) => ({
        id: group.id,
        name: group.name,
        pipelines: group.pipelines.map((pipeline) => ({
          id: pipeline.id,
          name: pipeline.name,
          dealCount: pipeline.dealCount,

          stageCount: pipeline.stageCount,
          stages: stagesOf.get(pipeline.id)?.map((stage) => ({
            id: stage.id,
            name: stage.name,
            kind: stage.kind,
            dealCount: stage.dealCount,
          })),
        })),
      })),
      nextCursor: meta.nextCursor,
    };
  }

  /**
   * What an agent reads of the channels and of the account as a whole. A
   * device's settings and secrets are never part of an answer.
   */
  const CHANNELS_TOOLS: WhatsAppTool[] = [
    readTool({
      name: "account_overview",
      hints: READS,
      output: accountOverviewOutput,
      title: "Account overview",
      description: `A map of the account in one call: its devices and whether each works, the pipelines by group with their stages, the tags, the WhatsApp templates and the agents. Start here to learn the ids the other tools take. Only authorized sections are present. Omitted means unavailable. Up to 20 devices, 20 pipelines or empty groups, 20 templates and ${OVERVIEW_LIMIT} tags. Pass devicesNextCursor to devices_list and agentsNextCursor to agents_list for more. Pass pipelinesNextCursor to pipelines_list for more pipelines. A truncated template list has only a lower bound for total. Pass whatsappTemplates.nextCursor to templates_list.`,
      properties: {},
      args: NoArgsSchema,
      run: async (_args, { access }) => {
        const { accountId, features } = access;
        const can = (name: (typeof overviewTools)[number]) =>
          !features || allowsTool(features, name, true);
        const [devices, pipelineGroups, tags, templates, agents] =
          await Promise.all([
            can("devices_list") ? reachableDevices(access) : undefined,
            can("pipelines_list") ? pipelinesOf(accountId) : undefined,
            can("tags_list")
              ? deps.listTags().overview(accountId, OVERVIEW_LIMIT)
              : undefined,
            can("templates_list")
              ? deps.listAccountTemplates().page(accountId, null)
              : undefined,
            can("agents_list")
              ? deps.describeAgents().execute(accountId)
              : undefined,
          ]);
        return untrusted({
          devices: devices?.items.map(deviceSummary),
          ...(devices?.meta.nextCursor && {
            devicesNextCursor: devices.meta.nextCursor,
          }),
          pipelineGroups: pipelineGroups?.items,
          ...(pipelineGroups?.nextCursor && {
            pipelinesNextCursor: pipelineGroups.nextCursor,
          }),
          tags: tags && {
            total: tags.total,
            items: tags.items.map(({ id, label, contactCount }) => ({
              id,
              label,
              contactCount,
            })),
          },
          whatsappTemplates: templates && {
            ...capped(templates.items.map(templateSummary)),
            ...(templates.meta.nextCursor && {
              truncated: true,
              nextCursor: templates.meta.nextCursor,
            }),
          },
          ...(agents?.meta.nextCursor && {
            agentsNextCursor: agents.meta.nextCursor,
          }),
          agents: agents?.items.map(({ id, key, name, active }) => ({
            id,
            key,
            name,
            active,
          })),
        });
      },
    }),

    readTool({
      name: "devices_list",
      hints: READS,
      output: devicesListOutput,
      title: "List devices",
      description:
        "Lists the account's devices (WhatsApp numbers, official WhatsApp numbers and Instagram accounts) with their connection status and since when. A WHATSAPP device works when CONNECTED; an official one and an Instagram account, when ACTIVE. statusReason says why one does not. Pass meta.nextCursor as cursor until null.",
      ...cursorTool,
      run: async (query, { access }) => {
        const { items, meta } = await reachableDevices(access, query);
        return untrustedPage(items.map(deviceSummary), meta);
      },
    }),

    readTool({
      name: "devices_list_groups",
      hints: { ...READS, openWorld: true },
      output: devicesListGroupsOutput,
      title: "List a device's groups",
      description:
        "Lists the WhatsApp groups a number is in (jid and name), asked live: the device must be a WHATSAPP one and connected. Use the jid to send to the group.",
      properties: {
        deviceId: { type: "string", description: "From devices_list." },
      },
      required: ["deviceId"],
      args: DeviceArgsSchema,
      run: async ({ deviceId }, { access }) =>
        untrusted(
          await deps.listDeviceGroups().execute(access.accountId, deviceId),
        ),
    }),

    readTool({
      name: "templates_list",
      hints: READS,
      output: templatesListOutput,
      title: "List WhatsApp templates",
      description:
        "Lists the WhatsApp templates of the account's official numbers, or of one of them: name, language, category, status, the texts with their variables as they are ({{1}}) and variables (what a send has to fill in: key, component, label, example). Only one with canSend true can be sent, by the devices in deviceIds. sync is PENDING while queued or running, then DONE or FAILED. templates_sync requests a new import. Pass nextCursor back as cursor with the same device.",
      properties: {
        ...cursorTool.properties,
        deviceId: {
          type: "string",
          description: "An official device, from devices_list. Absent: all.",
        },
      },
      args: TemplatesListArgsSchema,
      run: async ({ deviceId, ...query }, { access }) => {
        const {
          items: templates,
          meta,
          sync,
        } = await deps
          .listAccountTemplates()
          .page(access.accountId, deviceId ?? null, query);
        return untrusted({
          templates: templates.map((template) => ({
            ...templateSummary(template),
            header: template.header,
            headerMedia: template.headerMedia,
            body: template.body,
            footer: template.footer,
            buttons: template.buttons,
            variables: template.variables,
            deviceIds: template.deviceIds,
          })),
          truncated: !!meta.nextCursor,
          ...(meta.nextCursor && { nextCursor: meta.nextCursor }),
          sync,
        });
      },
    }),
  ];

  return CHANNELS_TOOLS;
}
