import { Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  Button,
  chakra,
  Flex,
  Heading,
  Icon,
  SimpleGrid,
  Skeleton,
  Text,
} from "@chakra-ui/react";
import { useFeature } from "@/core/access/FeatureContext";
import {
  FiArrowLeft,
  FiChevronRight,
  FiLayers,
  FiList,
  FiClock,
  FiMessageCircle,
  FiSmartphone,
} from "@/design-system/foundations/icons";
import { DevicesListPage } from "@/modules/devices/routes";
import { TemplatesPage } from "@/modules/templates/routes";
import { useActiveSeat } from "@/modules/auth";
import {
  SectorsPanel,
  QuickTextsPanel,
  AccountScheduledPanel,
} from "../routes";

export function InboxTools({
  onClose,
  onOpen,
}: {
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation("conversations");
  const { t: settings } = useTranslation("settings");
  const seat = useActiveSeat();
  const tools = [
    {
      key: "sectors",
      icon: FiLayers,
      enabled: seat?.role === "ADMIN" && seat.features.includes("INBOX"),
      content: <SectorsPanel />,
    },
    {
      key: "quick-texts",
      icon: FiList,
      enabled: true,
      content: <QuickTextsPanel />,
    },
    {
      key: "scheduled-messages",
      icon: FiClock,
      enabled: useFeature("SCHEDULED_MESSAGES"),
      content: <AccountScheduledPanel onOpen={onOpen} />,
    },
    {
      key: "templates",
      icon: FiMessageCircle,
      enabled: useFeature("TEMPLATES"),
      content: <TemplatesPage embedded />,
    },
    {
      key: "devices",
      icon: FiSmartphone,
      enabled: useFeature("DEVICES"),
      content: <DevicesListPage />,
    },
  ] as const;
  const [selected, setSelected] = useState<
    (typeof tools)[number]["key"] | null
  >(null);
  const active = tools.find((tool) => tool.enabled && tool.key === selected);
  return (
    <Box
      h="full"
      overflowY="auto"
      bg="bg.canvas"
      p={{ base: "4", md: "6" }}
      data-cy="inbox-tools-panel"
    >
      <Button
        variant="ghost"
        size="sm"
        mb="4"
        onClick={() => (active ? setSelected(null) : onClose())}
      >
        <FiArrowLeft />
        {t(active ? "tools.title" : "title")}
      </Button>
      {active ? (
        <Suspense fallback={<Skeleton h="320px" />}>{active.content}</Suspense>
      ) : (
        <>
          <Heading as="h2" fontSize="xl" mb="5">
            {t("tools.title")}
          </Heading>
          <SimpleGrid columns={{ base: 1, xl: 2 }} gap="4">
            {tools
              .filter((tool) => tool.enabled)
              .map(({ key, icon: Glyph }) => (
                <chakra.button
                  key={key}
                  type="button"
                  display="flex"
                  gap="3"
                  alignItems="start"
                  bg="bg.surface"
                  borderWidth="1px"
                  borderColor="border.subtle"
                  borderRadius="xl"
                  p="5"
                  textAlign="start"
                  cursor="pointer"
                  _hover={{ borderColor: "border.brand", shadow: "sm" }}
                  onClick={() => setSelected(key)}
                  data-cy={"inbox-tool-" + key}
                >
                  <Flex
                    as="span"
                    boxSize="10"
                    flexShrink={0}
                    align="center"
                    justify="center"
                    bg="bg.brand.subtle"
                    color="text.brand"
                    borderRadius="lg"
                  >
                    <Icon boxSize="5">
                      <Glyph />
                    </Icon>
                  </Flex>
                  <Box as="span" flex="1">
                    <Text
                      as="span"
                      display="block"
                      fontWeight="semibold"
                      color="text.primary"
                    >
                      {settings("page.nav." + key + ".label")}
                    </Text>
                    <Text
                      as="span"
                      display="block"
                      fontSize="sm"
                      color="text.muted"
                      mt="1"
                    >
                      {settings("page.nav." + key + ".description")}
                    </Text>
                  </Box>
                  <Icon color="text.muted" mt="1">
                    <FiChevronRight />
                  </Icon>
                </chakra.button>
              ))}
          </SimpleGrid>
        </>
      )}
    </Box>
  );
}
