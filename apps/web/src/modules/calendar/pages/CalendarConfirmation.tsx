import { Button, Center, Heading, Stack, Text } from "@chakra-ui/react";

import { useTranslation } from "react-i18next";
import { Panel } from "@/design-system/layout/Panel";

import { useCalendarLink } from "../hooks/useConfirmation";
import { useConfirmation } from "../hooks/useConfirmation";
export function CalendarConfirmation() {
  const revision = useCalendarLink();
  return <Confirm key={revision} revision={revision} />;
}
function Confirm({ revision }: { revision: number }) {
  const { t } = useTranslation("calendar");
  const { expired, submit, confirm } = useConfirmation(revision);
  return (
    <Center minH="100dvh" p="4">
      <Panel p="6" maxW="md">
        <Stack gap="4">
          <Heading size="lg">
            {t(confirm.isSuccess ? "thanks" : "confirm")}
          </Heading>
          {!confirm.isSuccess && (
            <>
              <Text role="status">
                {t(
                  expired
                    ? "expired"
                    : confirm.isError
                      ? "loadError"
                      : "prompt",
                )}
              </Text>
              {!expired && (
                <Button
                  colorPalette="brand"
                  loading={confirm.isPending}
                  onClick={submit}
                >
                  {t("confirm")}
                </Button>
              )}
            </>
          )}
        </Stack>
      </Panel>
    </Center>
  );
}
