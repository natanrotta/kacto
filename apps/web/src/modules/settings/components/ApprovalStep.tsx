import type { ReactNode } from "react";
import { Box, Flex, Text } from "@chakra-ui/react";
import { FiCheck, FiLock } from "@/design-system/foundations/icons";

interface ApprovalStepProps {
  step: number;
  title: string;
  description: string;
  state: "done" | "current" | "locked";
  action?: ReactNode;
  children?: ReactNode;
}

export function ApprovalStep({
  step,
  title,
  description,
  state,
  action,
  children,
}: ApprovalStepProps) {
  const locked = state === "locked";
  const done = state === "done";
  return (
    <Flex
      as="section"
      align="start"
      gap="3"
      p={{ base: 4, md: 5 }}
      borderTopWidth={step > 1 ? "1px" : 0}
      borderColor="border.subtle"
    >
      <Flex
        boxSize="8"
        flexShrink={0}
        align="center"
        justify="center"
        rounded="full"
        bg={
          done
            ? "status.success.bg"
            : locked
              ? "status.neutral.bg"
              : "bg.brand.solid"
        }
        color={
          done ? "status.success.fg" : locked ? "text.muted" : "text.onBrand"
        }
        fontWeight="semibold"
        fontSize="sm"
        aria-hidden
      >
        {done ? <FiCheck size={16} /> : step}
      </Flex>
      <Box minW={0} flex="1">
        <Flex align="center" gap="3" wrap="wrap">
          <Box minW={0} flex={locked ? "1" : "1 1 300px"}>
            <Text
              as="h3"
              textStyle="sectionTitle"
              color={locked ? "text.secondary" : "text.primary"}
            >
              {title}
            </Text>
            <Text fontSize="sm" color="text.muted" mt="1">
              {description}
            </Text>
          </Box>
          {locked ? (
            <Box color="text.muted" aria-hidden>
              <FiLock size={15} />
            </Box>
          ) : (
            action
          )}
        </Flex>
        {children && !locked ? (
          <Box mt="3" maxW="640px">
            {children}
          </Box>
        ) : null}
      </Box>
    </Flex>
  );
}
