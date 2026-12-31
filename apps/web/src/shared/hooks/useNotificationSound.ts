import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";

/** The same short Kacto CRM pop for messages and requests for a person. */
export const NOTIFICATION_SOUND_URL = "/sounds/pop.wav";

export const NotificationsMuted = createContext(false);
export function useNotificationSound() {
  const muted = useContext(NotificationsMuted);
  const silent = useRef(muted);
  // The agent summary may already have queued a callback before mute.
  useLayoutEffect(() => {
    silent.current = muted;
    return () => {
      silent.current = true;
    };
  }, [muted]);
  const audio = useRef<HTMLAudioElement | null>(null);
  return useCallback(() => {
    if (silent.current) return;
    try {
      audio.current ??= new Audio(NOTIFICATION_SOUND_URL);
      audio.current.currentTime = 0;
      void audio.current.play()?.catch(() => undefined);
    } catch {
      // The browser may block sound until the first user interaction.
    }
  }, []);
}
