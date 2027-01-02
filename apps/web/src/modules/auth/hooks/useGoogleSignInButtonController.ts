import { useColorMode } from "@/design-system/primitives/color-mode";
import { useEffect, useRef, useState } from "react";

export interface GoogleSignInButtonProps {
  clientId: string;
  mode: "signIn" | "register";
  onSuccess: (credential: string) => void;
  onError: () => void;
}

// A content blocker can serve an empty script with a successful load event.
// GoogleLogin silently skips missing SDK methods.
function hasGoogleIdentity() {
  const { google } = window as Window & {
    google?: {
      accounts?: { id?: { initialize?: unknown; renderButton?: unknown } };
    };
  };
  const id = google?.accounts?.id;
  return (
    typeof id?.initialize === "function" &&
    typeof id.renderButton === "function"
  );
}

// Google Identity Services renders its button inside an iframe that CSS can't
// reach, and only accepts a pixel width (Google caps it at 400px). So we measure
// the container and feed GSI a px width, making the button track the login card
// width responsively instead of rendering at its intrinsic chip size.
const GSI_MAX_WIDTH = 400;
const SCRIPT_TIMEOUT_MS = 10_000;

export function useGoogleSignInButtonController() {
  const { colorMode } = useColorMode();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(
      () => setStatus("error"),
      SCRIPT_TIMEOUT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [status]);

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

  return {
    colorMode,
    containerRef,
    width,
    status,
    loaded: () => {
      const next = hasGoogleIdentity() ? "ready" : "error";
      setStatus((current) => (current === "loading" ? next : current));
    },
    failed: () => setStatus("error"),
  };
}
