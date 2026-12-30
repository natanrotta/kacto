import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import { ForbiddenError } from "@shared/error";
import {
  bulkOperationsGetOutput,
  customFieldTemplatesListOutput,
} from "./crm-outputs";
import { READS } from "@modules/public-api/application/service/tool-hints";

import { z } from "zod";
import { ListCustomFieldTemplatesUseCase } from "@modules/custom-fields/application/use-case/templates";
import { readTool } from "./read-tool.builder";
import { cursorTool } from "./cursor-tool";
import { untrustedPage, wholeUntrusted } from "./tool-answer";
import type { WhatsAppTool } from "./whatsapp-tools.service";
export function createCustomFieldsTools(deps: {
  bulkOperations: () => BulkOperations;
  listCustomFieldTemplates: () => ListCustomFieldTemplatesUseCase;
}) {
  const CUSTOM_FIELDS_TOOLS: WhatsAppTool[] = [
    readTool({
      name: "bulk_operations_get",
      requiresAgent: true,
      hints: READS,
      output: bulkOperationsGetOutput,
      title: "Check a bulk operation",
      description:
        "Read this agent's operation by id. Returns processed, failed, status, and up to 100 failure samples. An approved action can also be found by its actionId.",
      properties: { id: { type: "string" } },
      required: ["id"],
      args: z.object({ id: z.string().uuid() }).strict(),
      run: async ({ id }, { access, agent }) => {
        if (!agent) throw new ForbiddenError();
        const result = await deps.bulkOperations().get(
          {
            accountId: access.accountId,
            agentId: agent.id,
            ...(access.features && { readerFeatures: access.features }),
          },
          id,
        );
        if (
          access.features &&
          !access.features.includes(
            result.kind === "contact" ? "CONTACTS" : "PIPELINE",
          )
        )
          throw new ForbiddenError();
        return wholeUntrusted(result);
      },
    }),
    readTool({
      name: "custom_field_templates_list",
      hints: READS,
      output: customFieldTemplatesListOutput,
      title: "List custom field templates",
      description:
        "Active templates for contacts_link_template and deals_link_template, with their field labels. Pass meta.nextCursor as cursor until null.",
      ...cursorTool,
      run: async (query, { access }) => {
        const { items, meta } = await deps
          .listCustomFieldTemplates()
          .execute(access.accountId, { ...query, state: "active" });
        return untrustedPage(
          items.map(({ id, name, fields }) => ({
            id,
            name,
            fields: fields.map((f) => f.label),
          })),
          meta,
        );
      },
    }),
  ];

  return CUSTOM_FIELDS_TOOLS;
}
