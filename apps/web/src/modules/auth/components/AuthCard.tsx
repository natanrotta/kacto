import { AuthTabs } from "./AuthTabs";
import { SectionCard } from "@/design-system/layout/SectionCard";

import { Box, Heading, Stack, Text } from "@chakra-ui/react";

import { useAuthCardController } from "@/modules/auth/hooks/useAuthCardController";
import type { AuthCardProps } from "@/modules/auth/hooks/useAuthCardController";

export function AuthCard(props: AuthCardProps) {
  const { title, subtitle, children, t, isSplit, rootRef } =
    useAuthCardController(props);

  return (
    <Box ref={rootRef} w="full">
      <SectionCard
        animateOnMount={false}
        p={{ base: 5, md: 8 }}
        {...(isSplit && {
          borderWidth: 0,
          borderRadius: "20px",
          boxShadow:
            "0 0 0 6px {colors.bg.surface/26}, 0 20px 64px -26px {colors.bg.backdrop/42}",
          py: { base: 6, md: "30px" },
        })}
      >
        {props.tab && <AuthTabs active={props.tab} />}
        <Stack gap={isSplit ? 1.5 : 2} mb={isSplit ? "22px" : 6}>
          {!isSplit && (
            <Text textStyle="label" color="text.brand">
              {t("platform.name")}
            </Text>
          )}
          <Heading
            as="h2"
            textStyle={isSplit ? undefined : "display"}
            fontWeight={isSplit ? "650" : undefined}
            fontSize={isSplit ? "20px" : undefined}
            lineHeight={isSplit ? "28px" : undefined}
            letterSpacing={isSplit ? "-0.03em" : undefined}
            color="text.primary"
          >
            {title}
          </Heading>
          <Text color="text.secondary" fontSize={isSplit ? "14px" : "md"}>
            {subtitle}
          </Text>
        </Stack>
        {children}
      </SectionCard>
    </Box>
  );
}
