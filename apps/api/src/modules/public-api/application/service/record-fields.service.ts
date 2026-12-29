import type {
  CustomFieldValue,
  RecordCustomFieldsDTO,
} from "@kacto/shared-types";
import { GetRecordCustomFieldsUseCase } from "@modules/custom-fields/application/use-case/records";
import type { RecordRef } from "@modules/custom-fields/domain/repository/record-custom-fields-repository.interface";

type RecordFieldDTO =
  RecordCustomFieldsDTO["templates"][number]["fields"][number];

/** An option by its label: an agent never needs its id. */
export const readableAnswer = (
  { options }: Pick<RecordFieldDTO, "options">,
  value: CustomFieldValue | null,
): CustomFieldValue | null => {
  const label = (id: string) =>
    options.find((option) => option.id === id)?.label ?? id;
  if (Array.isArray(value)) return value.map(label);
  return typeof value === "string" ? label(value) : value;
};
export function createFieldReader(deps: {
  getRecordCustomFields: () => GetRecordCustomFieldsUseCase;
}) {
  /** The custom fields of a contact or a deal as an agent reads them, and as it
   *  answers them (`contacts_set_fields`, `deals_set_fields`). */
  async function customFieldsOf(record: RecordRef) {
    const { templates } = await deps.getRecordCustomFields().execute(record);
    return templates.flatMap((template) =>
      template.fields.map((field) => ({
        fieldId: field.id,
        template: template.name,
        label: field.label,
        type: field.type,
        ...(field.options.length > 0 && {
          options: field.options
            .filter(({ isArchived }) => !isArchived)
            .map(({ label }) => label),
        }),
        isRequired: field.isRequired,
        value: readableAnswer(field, field.value),
      })),
    );
  }

  return { customFieldsOf };
}
