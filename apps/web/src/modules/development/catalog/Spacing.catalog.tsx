import type { CatalogEntry } from "./entry";
import { useState } from "react";
import {
  Box,
  Code,
  Flex,
  Grid,
  Heading,
  Icon,
  SimpleGrid,
  Text,
  chakra,
} from "@chakra-ui/react";
import { radii } from "@kacto/theme";
import { FiCalendar, FiClock, FiUser } from "@/design-system/foundations/icons";
import { useGuideText } from "../hooks/useGuideText";

const spaces = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16];

function SpacingDoc() {
  const t = useGuideText();
  const [gap, setGap] = useState(4);
  const [radius, setRadius] = useState("lg");
  return (
    <>
      <Grid
        templateColumns={{
          base: "minmax(0,1fr)",
          xl: "minmax(0,3fr) minmax(0,2fr)",
        }}
        borderWidth="1px"
        borderColor="border.default"
        borderRadius="xl"
        overflow="hidden"
      >
        <Box p={5}>
          <Text textStyle="label" mb={3}>
            {t("space")}
          </Text>
          <SimpleGrid columns={{ base: 1, sm: 2 }} gap={1}>
            {spaces.map((value) => (
              <chakra.button
                key={value}
                minW={0}
                type="button"
                display="flex"
                alignItems="center"
                gap={2}
                px={2}
                py={3}
                textStyle="mono"
                fontSize="xs"
                borderRadius="md"
                aria-label={t("space") + " " + value}
                aria-pressed={gap === value}
                bg={gap === value ? "bg.brand.subtle" : undefined}
                _hover={{ bg: "bg.hover" }}
                onClick={() => setGap(value)}
              >
                <Text as="span" w={6} textAlign="start">
                  {value}
                </Text>
                <Box
                  as="span"
                  h={3}
                  w={value}
                  bg="bg.brand.solid"
                  borderRadius="sm"
                />
                <Text as="span" ms="auto" color="text.muted">
                  {value * 0.25}rem
                </Text>
              </chakra.button>
            ))}
          </SimpleGrid>
        </Box>
        <Flex
          direction="column"
          justify="center"
          align="center"
          bg="bg.subtle"
          gap={8}
          p={5}
          overflow="auto"
        >
          <Flex gap={gap} wrap="wrap" justify="center">
            {[FiCalendar, FiClock, FiUser].map((icon, index) => (
              <Flex
                key={index}
                boxSize={16}
                align="center"
                justify="center"
                bg="bg.brand.solid"
                color="text.onBrand"
                borderRadius={radius}
              >
                <Icon as={icon} boxSize={6} />
              </Flex>
            ))}
          </Flex>
          <Code
            size="sm"
            aria-live="polite"
          >{`gap={${gap}} borderRadius="${radius}"`}</Code>
        </Flex>
      </Grid>
      <Heading as="h2" textStyle="title" mt={5} mb={4}>
        {t("radius")}
      </Heading>
      <SimpleGrid minChildWidth="6rem" gap={3}>
        {Object.entries(radii).map(([name, token]) => (
          <chakra.button
            key={name}
            type="button"
            display="flex"
            flexDirection="column"
            alignItems="center"
            borderWidth="1px"
            borderRadius="lg"
            borderColor={name === radius ? "border.focus" : "border.default"}
            _hover={{ bg: "bg.hover" }}
            py={4}
            aria-label={t("radius") + " " + name}
            aria-pressed={name === radius}
            onClick={() => setRadius(name)}
          >
            <Box
              as="span"
              boxSize={12}
              bg="bg.brand.subtle"
              borderWidth="1px"
              borderColor="border.brand"
              borderRadius={name}
            />
            <Text as="span" mt={3} fontWeight="medium" fontSize="sm">
              {name}
            </Text>
            <Text as="span" color="text.muted" fontSize="xs" textStyle="mono">
              {String(token.value)}
            </Text>
          </chakra.button>
        ))}
      </SimpleGrid>
    </>
  );
}

export default {
  id: "spacing",
  title: "Espaçamento e raios",
  group: "fundamentos",
  components: ["Espaçamento"],
  description:
    "Ajuste a distância entre elementos e o raio dos cantos no mesmo exemplo.",
  rule: "Use a escala do tema para manter o ritmo entre controles e grupos.",
  avoid: "Evite valores em pixels quando houver um token equivalente.",
  order: 230,
  Preview: SpacingDoc,
} satisfies CatalogEntry;
