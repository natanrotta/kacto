import { useTranslation } from "react-i18next";
import { CUSTOM_FIELD_TYPES, type CustomFieldType } from "@kacto/shared-types";
import { FiFilter } from "@/design-system/foundations/icons";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import { FIELD_TYPE_ICONS, type TypeFilter } from "../utils/fieldTypes";

export function FieldTypeFilter({
  types = CUSTOM_FIELD_TYPES,
  value,
  onChange,
}: {
  types?: readonly CustomFieldType[];
  value: TypeFilter;
  onChange: (filter: TypeFilter) => void;
}) {
  const { t } = useTranslation("customFields");
  return (
    <FilterMenu<TypeFilter>
      label={t("editor.filter")}
      icon={FiFilter}
      value={value}
      allValue="ALL"
      options={[
        { value: "ALL", label: t("editor.all") },
        ...types.map((type) => {
          const TypeIcon = FIELD_TYPE_ICONS[type];
          return { value: type, label: t(`types.${type}`), icon: <TypeIcon /> };
        }),
      ]}
      onChange={onChange}
      dataCy="custom-field-filter"
    />
  );
}
