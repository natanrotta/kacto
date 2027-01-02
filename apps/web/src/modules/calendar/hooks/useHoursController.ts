import { clock, minutes } from "@/shared/utils/date/calendar";
import { useTranslation } from "react-i18next";
import { useHoursQuery } from "../application/queries/useCalendar";
import { useAuth } from "@/modules/auth";
import { useFormState } from "@/shared/hooks/useFormState";
import { useNotify } from "@/shared/hooks/useNotify";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import type {
  CalendarSettingsDTO,
  CalendarSettingsInput,
  CalendarWindow,
} from "@kacto/shared-types";
import { useSaveHoursMutation } from "../application/mutations/useCalendarMutations";
import { validDuration, validWindows } from "../utils/calendar";

export function useOpeningHours() {
  return useHoursQuery();
}
export function useHoursController(
  data: CalendarSettingsDTO,
  scope: CalendarSettingsInput["scope"],
) {
  const { t, i18n } = useTranslation("calendar");
  const { user } = useAuth();
  const { showError, showSuccess } = useNotify();
  const admin = user?.active?.role === "ADMIN";
  const current = scope === "personal" ? data.personal : data.account;
  const { formData, setField, isDirty, reset } = useFormState({
    ...(current ?? data.account),
    inherit: !current,
  });
  useUnsavedChangesGuard(isDirty);
  const { duration, windows, inherit } = formData;
  const valid = inherit || (validDuration(duration) && validWindows(windows));
  const save = useSaveHoursMutation();
  function change(target: CalendarWindow, value: Partial<CalendarWindow>) {
    setField(
      "windows",
      windows.map((w) => (w === target ? { ...w, ...value } : w)),
    );
  }
  function add(weekday: number) {
    const previous = windows
      .filter((w) => w.weekday === weekday)
      .sort((a, b) => a.end.localeCompare(b.end))
      .pop();
    const start =
      previous && minutes(previous.end) < 1320
        ? minutes(previous.end) + 30
        : 540;
    setField("windows", [
      ...windows,
      {
        weekday,
        start: clock(start),
        end: clock(Math.min(1439, start + (previous ? 60 : 540))),
      },
    ]);
  }
  function submit() {
    if (!valid || !isDirty || save.isPending) return;
    save.mutate(
      { scope, hours: inherit ? null : { windows, duration } },
      {
        onSuccess: (result) => {
          const current =
            scope === "personal" ? result.personal : result.account;
          reset({ ...(current ?? result.account), inherit: !current });
          showSuccess(t("configured"));
        },
        onError: (e) => showError(e),
      },
    );
  }
  return {
    t,
    admin,
    language: i18n.language,
    inherit,
    windows,
    duration,
    setField,
    submit,
    isDirty,
    valid,
    save,
    add,
    change,
    remove: (target: CalendarWindow) =>
      setField(
        "windows",
        windows.filter((w) => w !== target),
      ),
  };
}
