import { randomUUID } from "node:crypto";
import { inject, injectable } from "tsyringe";
import {
  type MarketplaceFieldRoomDTO,
  type MarketplaceFieldTemplateDTO,
  type MarketplacePartDTO,
  MAX_CUSTOM_TEMPLATE_NAME_LENGTH,
  MAX_CUSTOM_TEMPLATES_PER_ACCOUNT,
  MAX_CUSTOM_TEMPLATES_PER_RECORD,
} from "@pingo/shared-types";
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
import { freeName } from "@modules/marketplace/util/free-name";

const fieldsOf = ({ fields }: MarketplaceFieldTemplateDTO) =>
  fields.map(({ label, type, options = [] }) => ({
    label,
    type,
    options: options.map((option) => ({ id: randomUUID(), label: option })),
    isRequired: false,
    defaultValue: null,
  }));

const roomOver = (existing: CustomFieldTemplateSummary[]) => {
  const inUse = existing.filter(({ isArchived }) => !isArchived);
  const left = (limit: number, taken: unknown[]) =>
    Math.max(0, limit - taken.length);
  return {
    account: left(MAX_CUSTOM_TEMPLATES_PER_ACCOUNT, inUse),
    contact: left(
      MAX_CUSTOM_TEMPLATES_PER_RECORD,
      inUse.filter(({ appliesToContacts }) => appliesToContacts),
    ),
    deal: left(
      MAX_CUSTOM_TEMPLATES_PER_RECORD,
      inUse.filter(({ appliesToDeals }) => appliesToDeals),
    ),
  };
};

/** The custom fields of a model. When they are the model itself, always new
 *  ones under a free name; inside a kit, the ones the account has under the
 *  same name are reused as they are, an archived one too: its name is taken,
 *  and only the user brings it back to use. */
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
    const existing = await this.templates.summaries(accountId);
    return {
      parts: this.match(contents, existing).map(({ part }) => part),
      room: roomOver(existing),
    };
  }

  async apply(
    accountId: string,
    contents: ModelContents,
    chosen: { name?: string; autoLink?: boolean },
  ): Promise<AppliedPart[]> {
    if (contents.fieldTemplates.length === 0) return [];
    const existing = await this.templates.summaries(accountId, {
      forWrite: true,
    });
    const isModel = contents.kind === "customFields";
    const parts: AppliedPart[] = [];
    for (const { part, template, id } of this.match(contents, existing)) {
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
    { kind, fieldTemplates }: ModelContents,
    existing: CustomFieldTemplateSummary[],
  ) {
    const isModel = kind === "customFields";
    const names = existing.map(({ name }) => name);
    return fieldTemplates.map((template) => {
      const { name, ...inside } = template;
      const key = fieldTemplatePart(name);
      const found = isModel
        ? undefined
        : existing.find((each) => fieldTemplatePart(each.name) === key);
      const part: MarketplacePartDTO = {
        key,
        type: "fieldTemplate",
        label: isModel
          ? freeName(name, names, MAX_CUSTOM_TEMPLATE_NAME_LENGTH)
          : (found?.name ?? name),
        ...inside,
        isNew: !found,
        ...(found?.isArchived && { isArchived: true as const }),
      };
      return { part, template, id: found?.id };
    });
  }
}
