import { type ReactNode } from "react";
import { Box, Flex, Icon, Stack, Text } from "@chakra-ui/react";

import { FiArrowRight, type IconType } from "@/design-system/foundations/icons";

import { GlyphTile } from "@/modules/pipeline/components/WebhookParts";

export function StepCard({
  icon,
  label,
  children,
}: {
  icon: IconType;
  label: string;
  children: ReactNode;
}) {
  return (
    <Stack
      gap="1.5"
      p="3"
      minW={0}
      borderRadius="lg"
      borderWidth="1px"
      borderColor="border.subtle"
      bg="bg.surface"
      boxShadow="shadow.card"
    >
      <Flex align="center" gap="2" mb="1">
        <GlyphTile icon={icon} />
        <Text
          fontSize="2xs"
          fontWeight="semibold"
          color="text.muted"
          textTransform="uppercase"
          letterSpacing="wide"
        >
          {label}
        </Text>
      </Flex>
      {children}
    </Stack>
  );
}

export function StepArrow() {
  return (
    <Flex
      align="center"
      justify="center"
      display={{ base: "none", sm: "flex" }}
      aria-hidden
    >
      <Icon boxSize="3.5" color="text.muted">
        <FiArrowRight />
      </Icon>
    </Flex>
  );
}

export function HeaderCell({
  children,
  ...rest
}: {
  children?: ReactNode;
  "aria-hidden"?: boolean;
}) {
  return (
    <Box
      as="th"
      textAlign="start"
      px="3"
      py="2"
      fontSize="2xs"
      fontWeight="semibold"
      color="text.muted"
      textTransform="uppercase"
      letterSpacing="wide"
      borderBottomWidth="1px"
      borderColor="border.subtle"
      {...rest}
    >
      {children}
    </Box>
  );
}

export function BodyCell({ children, w }: { children: ReactNode; w?: string }) {
  return (
    <Box
      as="td"
      px="3"
      py="2"
      w={w}
      verticalAlign="middle"
      borderBottomWidth="1px"
      borderColor="border.subtle"
      css={{ "tr:last-of-type > &": { borderBottomWidth: 0 } }}
    >
      {children}
    </Box>
  );
}

export function LabeledField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Stack gap="1.5">
      <Text fontSize="sm" fontWeight="medium" color="text.secondary">
        {label}
      </Text>
      {children}
    </Stack>
  );
}
