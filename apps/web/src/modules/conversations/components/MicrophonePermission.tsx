import { createElement, useEffect, useState } from "react";
import { Center, Icon, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiMic } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";

// The dedicated microphone control can re-open a denied permission.
// <usermedia> would also request the camera. Never use it for voice.
interface MicrophoneElement extends HTMLElement {
  track: MediaStreamTrack | null;
  ontrack: (() => void) | null;
}

interface Props {
  onClose: () => void;
  onRetry: () => void;
  onGranted: (track: MediaStreamTrack) => void;
  finalFocusEl: () => HTMLElement | null;
}

export function MicrophonePermission({
  onClose,
  onRetry,
  onGranted,
  finalFocusEl,
}: Props) {
  const { t } = useTranslation("conversations");
  const [native, setNative] = useState(
    () =>
      "HTMLMicrophoneElement" in window &&
      "ontrack" in document.createElement("microphone"),
  );

  const [permission, setPermission] = useState<PermissionState>();
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    const controller = new AbortController();
    // Observing a settings change must never start recording by itself.
    void navigator.permissions
      .query({ name: "microphone" as PermissionName })
      .then((status) => {
        if (controller.signal.aborted) return;
        const update = () => setPermission(status.state);
        update();
        status.addEventListener("change", update, {
          signal: controller.signal,
        });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  function connect(element: MicrophoneElement | null) {
    if (!element) return;
    element.ontrack = () => {
      const track = element.track;
      if (track) onGranted(track);
    };
    element.onerror = () => setNative(false);
    return () => {
      // A native prompt can resolve after the user has already left this chat.
      element.ontrack = () => element.track?.stop();
      element.onerror = null;
    };
  }

  return (
    <AppModal
      isOpen
      size="xs"
      title={t("voice.permissionTitle")}
      titleIcon={
        <Icon color="text.brand" boxSize="5">
          <FiMic />
        </Icon>
      }
      onClose={onClose}
      finalFocusEl={finalFocusEl}
      primaryActionLabel={t(
        permission === "granted" ? "voice.record" : "voice.retry",
      )}
      onPrimaryAction={onRetry}
    >
      <Stack gap="3">
        <Text fontSize="sm">{t("voice.permissionHint")}</Text>
        {/* A grant can precede the track event. Keep the native control mounted. */}
        {native && (
          <Center
            css={{
              "& microphone": {
                bg: "bg.brand.solid",
                color: "text.onBrand",
                fontWeight: "medium",
                fontSize: "sm",
                borderRadius: "md",
                px: "4",
                py: "2",
                cursor: "pointer",
              },
            }}
          >
            {createElement("microphone", { ref: connect, tabIndex: 0 })}
          </Center>
        )}
        <Stack gap="2" color="text.secondary" fontSize="xs" aria-live="polite">
          {permission !== "granted" && (
            <Text>
              {t(permission === "denied" ? "voice.blocked" : "voice.denied")}
            </Text>
          )}
          <Text>
            {t(
              navigator.platform.startsWith("Mac") &&
                navigator.maxTouchPoints === 0
                ? "voice.mac"
                : "voice.system",
            )}
          </Text>
          {permission !== "granted" && (
            <Text color="text.muted">{t("voice.external")}</Text>
          )}
        </Stack>
      </Stack>
    </AppModal>
  );
}
