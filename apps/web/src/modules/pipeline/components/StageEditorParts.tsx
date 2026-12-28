import { Box, Flex, IconButton, Stack, Text } from "@chakra-ui/react";

import { useTranslation } from "react-i18next";

import { tagColorToken } from "@/modules/contacts";

import { FiFlag, FiLock, FiPlus } from "@/design-system/foundations/icons";
import { Chip } from "./EditableStage";

export function FixedHead({
  name,
  color,
  badge,
  icon,
}: {
  name: string;
  color: string;
  badge: string;
  icon: "lock" | "flag";
}) {
  const Glyph = icon === "lock" ? FiLock : FiFlag;
  return (
    <Stack gap="2.5">
      <Flex>
        <Chip>
          <Glyph aria-hidden size={10} />
          {badge}
        </Chip>
      </Flex>
      <Flex align="center" gap="2.5" minH="9">
        <Box
          boxSize="5"
          flexShrink={0}
          borderRadius="full"
          bg={tagColorToken(color)}
          aria-hidden
        />
        <Text fontSize="md" fontWeight="semibold" color="text.primary" truncate>
          {name}
        </Text>
      </Flex>
    </Stack>
  );
}

/** The gap between two columns: a hairline with a "+" that adds a stage there. */
export function InsertGap({
  disabled,
  onAdd,
}: {
  disabled: boolean;
  onAdd: () => void;
}) {
  const { t } = useTranslation("pipeline");
  return (
    <Flex
      position="relative"
      w="9"
      flexShrink={0}
      align="center"
      justify="center"
      css={{
        "&::before": {
          content: '""',
          position: "absolute",
          insetY: "3",
          left: "50%",
          w: "1px",
          bg: "border.subtle",
        },
      }}
    >
      <IconButton
        aria-label={t("stages.addHere")}
        size="xs"
        variant="outline"
        borderRadius="full"
        bg="bg.surface"
        color="text.muted"
        boxShadow="xs"
        disabled={disabled}
        onClick={onAdd}
        _hover={{
          color: "text.primary",
          borderColor: "border.strong",
          transform: "scale(1.08)",
        }}
        transition="transform 0.15s, color 0.15s, border-color 0.15s"
        data-cy="pipeline-stage-add"
      >
        <FiPlus />
      </IconButton>
    </Flex>
  );
}
