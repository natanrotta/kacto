import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import {
  Badge,
  Box,
  Button,
  Flex,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";

import { UserAvatar } from "@/design-system/media/UserAvatar";

import { FiRefreshCw } from "@/design-system/foundations/icons";

import { useDevQuickLoginPanelController } from "@/modules/development/hooks/useDevQuickLoginPanelController";

export function DevQuickLoginPanel() {
  const {
    t,
    users,
    isLoading,
    isError,
    refetch,
    impersonatingId,
    handleSelect,
  } = useDevQuickLoginPanelController();

  return (
    <Stack gap={4}>
      <Text fontSize="sm" color="text.secondary">
        {t("signIn.devLogin.hint")}
      </Text>

      {isLoading && <Skeleton height="64px" borderRadius="lg" />}

      {isError && (
        <Stack gap={3} align="flex-start">
          <Text fontSize="sm" color="text.secondary">
            {t("signIn.devLogin.loadError")}
          </Text>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            <FiRefreshCw />
            {t("signIn.devLogin.retry")}
          </Button>
        </Stack>
      )}

      {!isLoading && !isError && users.length === 0 && (
        <Text fontSize="sm" color="text.secondary">
          {t("signIn.devLogin.empty")}
        </Text>
      )}

      {users.map((user) => (
        <Button
          key={user.id}
          variant="outline"
          // A two-line row: it grows past the recipe's fixed height.
          h="auto"
          p={3}
          w="full"
          justifyContent="flex-start"
          textAlign="left"
          disabled={Boolean(impersonatingId)}
          onClick={() => void handleSelect(user)}
          data-cy={`dev-quick-login-user-${user.email}`}
        >
          <Flex align="center" gap={3} w="full" minW={0}>
            <UserAvatar avatarRef={user.avatarRef} size={32} />
            <Box flex="1" minW={0}>
              <Text
                fontSize="sm"
                fontWeight="500"
                color="text.primary"
                truncate
              >
                {user.name}
              </Text>
              <Text fontSize="xs" color="text.secondary" truncate>
                {user.email} · {user.accountName}
              </Text>
            </Box>
            {impersonatingId === user.id && <LoadingIndicator size="sm" />}
          </Flex>
        </Button>
      ))}
    </Stack>
  );
}

/** Marks anything that exists only in local development. */
export function DevBadge() {
  return (
    <Badge colorPalette="gray" size="sm">
      DEV
    </Badge>
  );
}
