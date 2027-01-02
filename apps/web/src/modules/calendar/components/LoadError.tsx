import { Button, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
export function LoadError({ retry }: { retry: () => unknown }) {
  const { t } = useTranslation("calendar");
  return (
    <Stack align="center" p="4" role="alert">
      <Text fontSize="sm">{t("loadError")}</Text>
      <Button size="sm" variant="outline" onClick={() => void retry()}>
        {t("retry")}
      </Button>
    </Stack>
  );
}
