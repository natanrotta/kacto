import { memo } from "react";
import { Button } from "@chakra-ui/react";

import { useWebhookTestButtonController } from "@/modules/devices/hooks/useWebhookTestButtonController";
import type { WebhookTestButtonProps } from "@/modules/devices/hooks/useWebhookTestButtonController";

/**
 * Sends a signed sample of one event to its saved URL and says how it went:
 * the HTTP status and the time, or why it did not arrive.
 */
export const WebhookTestButton = memo(function WebhookTestButton(
  props: WebhookTestButtonProps,
) {
  const { label, canTest, t, test, handleClick } =
    useWebhookTestButtonController(props);

  return (
    <Button
      size="xs"
      variant="outline"
      flexShrink={0}
      aria-label={t("webhooks.test.label", { hook: label })}
      title={canTest ? undefined : t("webhooks.test.unsaved")}
      disabled={!canTest}
      loading={test.isPending}
      onClick={handleClick}
    >
      {t("webhooks.test.action")}
    </Button>
  );
});
