import { SelectField } from "@/design-system/forms/SelectField";

import { useGroupRecipientFieldController } from "@/modules/messaging/hooks/useGroupRecipientFieldController";
import type { GroupRecipientFieldProps } from "@/modules/messaging/hooks/useGroupRecipientFieldController";

/**
 * Group picker for the "group" message type. Mounted only while that type is
 * active, so the groups (which need the device's live socket) are fetched only
 * then. The placeholder carries the list's state: loading, empty, offline
 * device, or any other failure.
 */
export function GroupRecipientField(props: GroupRecipientFieldProps) {
  const { value, onChange, error, t, options, placeholder } =
    useGroupRecipientFieldController(props);

  return (
    <SelectField
      label={t("fields.group")}
      placeholder={placeholder}
      options={options}
      value={value}
      onChange={onChange}
      error={error}
    />
  );
}
