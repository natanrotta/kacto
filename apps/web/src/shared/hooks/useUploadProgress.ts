import { useState, useRef, useCallback, useEffect } from "react";

export function useUploadProgress() {
  const [progress, setProgress] = useState<number | null>(null);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setProgress(null);
  }, []);
  const begin = useCallback(() => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setProgress(0);
    return {
      signal: controller.signal,
      onProgress: (value: number) => {
        if (current.current === controller && !controller.signal.aborted)
          setProgress(value);
      },
    };
  }, []);
  return { progress, begin, stop };
}
