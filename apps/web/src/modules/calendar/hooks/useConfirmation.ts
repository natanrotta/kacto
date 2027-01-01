import { useSyncExternalStore } from "react";
import { AppError } from "@/core/errors/AppError";
import {
  calendarRevision,
  calendarToken,
  forgetCalendarLink,
  onCalendarLink,
} from "@/core/security/invitation";
import { useConfirmEventMutation } from "../application/mutations/useCalendarMutations";

export function useCalendarLink() {
  return useSyncExternalStore(onCalendarLink, calendarRevision);
}
export function useConfirmation(revision: number) {
  const confirm = useConfirmEventMutation();
  const expired =
    !calendarToken() ||
    (confirm.error instanceof AppError && confirm.error.statusCode === 410);
  function submit() {
    const token = calendarToken();
    if (!token || confirm.isPending) return;
    confirm.mutate(token, {
      onSuccess: () => forgetCalendarLink(revision),
      onError: (e) => {
        if (e instanceof AppError && e.statusCode === 410)
          forgetCalendarLink(revision);
      },
    });
  }
  return { expired, submit, confirm };
}
