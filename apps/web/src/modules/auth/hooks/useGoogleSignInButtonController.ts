import { useColorMode } from "@/design-system/primitives/color-mode";
import { useEffect, useRef, useState } from "react";

export interface GoogleSignInButtonProps {
  mode: "signIn" | "register";
  onSuccess: (credential: string) => void;
  onError: () => void;
}

// Google Identity Services renders its button inside an iframe that CSS can't
// reach, and only accepts a pixel width (Google caps it at 400px). So we measure
// the container and feed GSI a px width, making the button track the login card
// width responsively instead of rendering at its intrinsic chip size.
const GSI_MAX_WIDTH = 400;
export function useGoogleSignInButtonController({
  onSuccess,
  onError,
}: GoogleSignInButtonProps) {
  const { colorMode } = useColorMode();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () =>
      setWidth(Math.min(Math.round(el.clientWidth), GSI_MAX_WIDTH));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { onSuccess, onError, colorMode, containerRef, width };
}
