import { randomUUID } from "node:crypto";
import { inject, injectable } from "tsyringe";
import {
  type MarketplaceFieldRoomDTO,
  type MarketplaceFieldTemplateDTO,
  type MarketplacePartDTO,
  MAX_CUSTOM_TEMPLATES_PER_ACCOUNT,
  MAX_CUSTOM_TEMPLATES_PER_RECORD,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { CreateCustomFieldTemplateUseCase } from "@modules/custom-fields/application/use-case/templates";
import type {
  CustomFieldTemplateSummary,
  ICustomFieldTemplatesRepository,
} from "@modules/custom-fields/domain/repository/custom-field-templates-repository.interface";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import {
  fieldTemplatePart,
  type ModelContents,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { matchingParts, matchPart } from "@modules/marketplace/util/match-part";

const fieldsOf = ({ fields }: MarketplaceFieldTemplateDTO) =>
  fields.map(({ label, type, options = [] }) => ({
    label,
    type,
    options: options.map((option) => ({ id: randomUUID(), label: option })),
    isRequired: false,
    defaultValue: null,
  }));

const initialRoom = () => ({
  account: MAX_CUSTOM_TEMPLATES_PER_ACCOUNT,
  contact: MAX_CUSTOM_TEMPLATES_PER_RECORD,
  deal: MAX_CUSTOM_TEMPLATES_PER_RECORD,
});

@injectable()
export class FieldTemplatePartsService {
  constructor(
    @inject(DI_TOKENS.CustomFieldTemplatesRepository)
    private readonly templates: ICustomFieldTemplatesRepository,
    @inject(CreateCustomFieldTemplateUseCase)
    private readonly createTemplate: CreateCustomFieldTemplateUseCase,
  ) {}

  async plan(
    accountId: string,
    contents: ModelContents,
  ): Promise<{ parts: MarketplacePartDTO[]; room?: MarketplaceFieldRoomDTO }> {
    if (contents.fieldTemplates.length === 0) return { parts: [] };
    const room = initialRoom();
    const existing = await matchingParts(
      (after) => this.templates.summaries(accountId, { after }),
      contents.fieldTemplates,
      contents.previous,
      "fieldTemplate",
      undefined,
      (template) => {
        if (template.isArchived) return;
        room.account = Math.max(0, room.account - 1);
        if (template.appliesToContacts)
          room.contact = Math.max(0, room.contact - 1);
        if (template.appliesToDeals) room.deal = Math.max(0, room.deal - 1);
      },
    );
    return {
      parts: this.match(contents, existing).map(({ part }) => part),
      room,
    };
  }

  async apply(
    accountId: string,
    contents: ModelContents,
    chosen: { name?: string; autoLink?: boolean },
  ): Promise<AppliedPart[]> {
    if (contents.fieldTemplates.length === 0) return [];
    const isModel = contents.kind === "customFields";
    const existing = await matchingParts(
      (after) =>
        this.templates.summaries(accountId, { after, forWrite: !after }),
      contents.fieldTemplates,
      contents.previous,
      "fieldTemplate",
      isModel ? chosen.name : undefined,
    );
    const parts: AppliedPart[] = [];
    for (const { part, template, id } of this.match(
      contents,
      existing,
      isModel ? chosen.name : undefined,
    )) {
      if (id !== undefined) {
        parts.push({ ...part, id });
        continue;
      }
      const isLinked = isModel && chosen.autoLink === true;
      const made = await this.createTemplate.execute({
        accountId,
        name: (isModel && chosen.name) || part.label,
        description: template.description,
        appliesToContacts: isLinked && template.record === "contact",
        appliesToDeals: isLinked && template.record === "deal",
        fields: fieldsOf(template),
      });
      parts.push({ ...part, label: made.name, id: made.id });
    }
    return parts;
  }

  /** Each template wanted with the one of the account it is, if any. */
  private match(
    { previous, fieldTemplates }: ModelContents,
    existing: CustomFieldTemplateSummary[],
    chosen?: string,
  ) {
    return fieldTemplates.map((template) => {
      const { name, ...inside } = template;
      const key = fieldTemplatePart(name);
      const found = matchPart(
        existing,
        previous,
        "fieldTemplate",
        key,
        name,
        chosen,
      );
      const part: MarketplacePartDTO = {
        key,
        type: "fieldTemplate",
        label: found?.name ?? name,
        ...inside,
        isNew: !found,
        ...(found?.isArchived && { isArchived: true as const }),
      };
      return { part, template, id: found?.id };
    });
  }
}
