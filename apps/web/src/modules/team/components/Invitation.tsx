import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { useInvitation } from "@/modules/team/application/useInvitation";
import { Button, Heading, Skeleton, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useAuth, useSelectAccount } from "@/modules/auth";
import { dismissInvitation } from "@/core/security/invitation";
export function Invitation({ token }: { token: string }) {
  const { user, signOut } = useAuth();
  const select = useSelectAccount();
  const { t } = useTranslation("settings");
  const { info, error, busy, accept } = useInvitation(token, user?.id, select);
  const phase = useLoadingPhase(!info && !error);
  return (
    <Stack maxW="md" mx="auto" p="8" gap="4">
      <Heading>{t("team.invitation")}</Heading>
      <Text>{user?.email}</Text>
      {error ? (
        <Text role="alert">{t("team.failed")}</Text>
      ) : phase !== "ready" ? (
        <DelayedSkeleton phase={phase}>
          <Skeleton h="5" mb="4" w="70%" />
          <Skeleton h="10" />
        </DelayedSkeleton>
      ) : info ? (
        <>
          <Text>
            {info.name} · {t("team." + info.role)}
          </Text>
          <Button loading={busy} onClick={() => void accept()}>
            {t("team.accept")}
          </Button>
        </>
      ) : null}
      <Button variant="outline" onClick={() => void signOut()}>
        {t("team.change")}
      </Button>
      <Button
        variant="ghost"
        onClick={() => {
          dismissInvitation();
          window.location.reload();
        }}
      >
        {t("team.cancel")}
      </Button>
    </Stack>
  );
}
