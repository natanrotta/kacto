import type { CatalogEntry } from "./entry";
import { Box, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { ColorModeToggle } from "@/design-system/actions/ColorModeToggle";

const surfaces = [
  "bg.canvas",
  "bg.surface",
  "bg.elevated",
  "bg.sunken",
  "bg.muted",
] as const;

function Surfaces() {
  return (
    <SimpleGrid minChildWidth="9rem" gap={3}>
      {surfaces.map((surface) => (
        <Box
          key={surface}
          bg={surface}
          borderWidth="1px"
          borderColor="border.default"
          borderRadius="lg"
          p={4}
          minH={20}
        >
          <Text textStyle="mono" fontSize="xs" color="text.secondary">
            {surface}
          </Text>
        </Box>
      ))}
    </SimpleGrid>
  );
}

function ThemeDoc() {
  return (
    <Stack gap={4} align="start">
      <ColorModeToggle shape="labeled" />
      <Box w="full">
        <Surfaces />
      </Box>
    </Stack>
  );
}

export default {
  id: "theme",
  title: "Tema claro e escuro",
  group: "fundamentos",
  components: ["Tema"],
  description:
    "Alterne o tema da interface ou compare as superfícies nos dois modos na aba Comparar.",
  rule: "Escolha a superfície pelo papel que ela tem na hierarquia da tela.",
  avoid: "Evite cores fixas que percam contraste ao trocar o tema.",
  order: 240,
  Doc: ThemeDoc,
  Preview: Surfaces,
} satisfies CatalogEntry;
