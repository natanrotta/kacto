import { useRef, type PropsWithChildren } from "react";

import { useTranslation } from "react-i18next";
import { useEnterOnMount } from "@/design-system/motion";

/** Horizontal distance the card travels on a sign-in ↔ register swap. */
const SWAP_OFFSET = 64;

export interface AuthCardProps extends PropsWithChildren {
  /** `split`: the floating card next to the hero. `centered`: the secondary
   *  steps, which carry the platform name above the title instead. */
  variant: "split" | "centered";
  title: string;
  subtitle: string;
  /** Side the card slides in from after switching between sign-in and
   *  register; without it the card fades up. */
  enterFrom?: "left" | "right";
}
export function useAuthCardController({
  variant,
  title,
  subtitle,
  enterFrom,
  children,
}: AuthCardProps) {
  const { t } = useTranslation("common");
  const isSplit = variant === "split";

  const rootRef = useRef<HTMLDivElement>(null);
  useEnterOnMount(
    rootRef,
    enterFrom
      ? {
          x: enterFrom === "left" ? -SWAP_OFFSET : SWAP_OFFSET,
          y: 0,
          durationMs: 400,
        }
      : { y: 12, durationMs: 300 },
  );
  return { title, subtitle, children, t, isSplit, rootRef };
}
