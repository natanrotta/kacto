import { useRef } from "react";
export function isFormInput(input: HTMLInputElement) {
  return (
    ["text", "email", "tel", "url", "password", "number"].includes(
      input.type,
    ) &&
    !input.matches(":disabled") &&
    !input.readOnly &&
    !input.closest(
      '[hidden], [inert], [aria-hidden="true"], [role="combobox"], [data-scope="popover"]',
    )
  );
}

export function useModalFocus() {
  const body = useRef<HTMLDivElement>(null);
  const initialFocus = () =>
    Array.from(body.current?.querySelectorAll("input") ?? []).find(
      isFormInput,
    ) ?? null;
  return { body, initialFocus };
}
