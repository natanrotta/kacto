import { SectionCard } from "@/design-system/layout/SectionCard";

import { Box, Heading, Stack, Text } from "@chakra-ui/react";

import { useAuthCardController } from "@/modules/auth/hooks/useAuthCardController";
import type { AuthCardProps } from "@/modules/auth/hooks/useAuthCardController";

export function AuthCard(props: AuthCardProps) {
  const { title, subtitle, children, t, isSplit, rootRef } =
    useAuthCardController(props);

  return (
    // A panel on the canvas, like every card of the app.
    <Box ref={rootRef} w="full">
      <SectionCard animateOnMount={false} p={{ base: 6, md: 8 }}>
        <Stack gap={isSplit ? 1.5 : 2} mb={isSplit ? 7 : 6}>
          {!isSplit && (
            <Text textStyle="label" color="text.brand">
              {t("platform.name")}
            </Text>
          )}
          <Heading as="h2" textStyle="display" color="text.primary">
            {title}
          </Heading>
          <Text color="text.secondary" fontSize="md">
            {subtitle}
          </Text>
        </Stack>
        {children}
      </SectionCard>
    </Box>
  );
}
