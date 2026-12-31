import { useRef, type PropsWithChildren } from "react";

import { useTranslation } from "react-i18next";
import { useEnterOnMount } from "@/design-system/motion";

export interface AuthCardProps extends PropsWithChildren {
  /** `split`: the floating card next to the hero. `centered`: the secondary
   *  steps, which carry the platform name above the title instead. */
  variant: "split" | "centered";
  tab?: "signIn" | "register";
  title: string;
  subtitle: string;
}
export function useAuthCardController({
  variant,
  title,
  subtitle,
  children,
}: AuthCardProps) {
  const { t } = useTranslation("common");
  const isSplit = variant === "split";

  const rootRef = useRef<HTMLDivElement>(null);
  useEnterOnMount(rootRef, { y: 12, durationMs: 300 });
  return { title, subtitle, children, t, isSplit, rootRef };
}
