import type { SiteLeadSource } from "@kacto/shared-types";
import type { MouseEvent } from "react";

export type OpenWaitlist = (
  source: SiteLeadSource,
  opener: HTMLElement,
) => void;

/** A modified click still opens the inline form at the section's URL. */
export function leadTrigger(open: OpenWaitlist, source: SiteLeadSource) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    event.preventDefault();
    open(source, event.currentTarget);
  };
}
