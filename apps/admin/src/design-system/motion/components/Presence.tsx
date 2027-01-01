import { useCallback, useRef, type ReactNode } from "react";
import { usePresence } from "../hooks/usePresence";
import { useEnterOnChange } from "../hooks/effects";

export interface PresenceProps {
  open: boolean;
  children: ReactNode;
  effect?: "fade" | "slide" | "collapse";
}
const exits = {
  fade: { opacity: 0 },
  slide: { opacity: 0, y: 6 },
  collapse: { opacity: 0, scaleY: 0.9 },
};
export function Presence({ open, children, effect = "fade" }: PresenceProps) {
  const node = useRef<HTMLDivElement>(null);
  const find = useCallback(() => node.current, []);
  const visible = usePresence(open, String(open), find, exits[effect]);
  useEnterOnChange(node, visible, {
    y: effect === "slide" ? 6 : 0,
    scale: effect === "collapse" ? 0.96 : 1,
  });
  return visible ? <div ref={node}>{children}</div> : null;
}
