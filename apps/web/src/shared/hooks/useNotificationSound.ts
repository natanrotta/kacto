import { useCallback, useRef } from "react";

/** The same short Kacto CRM pop for messages and requests for a person. */
export const NOTIFICATION_SOUND_URL = "/sounds/pop.wav";

export function useNotificationSound() {
  const audio = useRef<HTMLAudioElement | null>(null);
  return useCallback(() => {
    try {
      audio.current ??= new Audio(NOTIFICATION_SOUND_URL);
      audio.current.currentTime = 0;
      void audio.current.play()?.catch(() => undefined);
    } catch {
      // The browser may block sound until the first user interaction.
    }
  }, []);
}
