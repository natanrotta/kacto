import { SelectControl } from "@/design-system/forms/SelectField";
import { useOptionFieldInputController } from "@/modules/custom-fields/hooks/useOptionFieldInputController";
import type { OptionFieldInputProps } from "@/modules/custom-fields/hooks/useOptionFieldInputController";

export function OptionFieldInput(props: OptionFieldInputProps) {
  const { multiple, onChange, field, t, selected, items } =
    useOptionFieldInputController(props);

  return (
    <SelectControl
      {...field}
      options={items}
      selected={selected}
      multiple={multiple}
      clearable
      placeholder={t("fields.select")}
      emptyText={t("fields.noOptions")}
      onChange={(next) =>
        onChange(!next.length ? null : multiple ? next : next[0]!)
      }
    />
  );
}
