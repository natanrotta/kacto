import { Code, Flex, Heading, Stack, Text } from "@chakra-ui/react";
import { textStyles } from "@kacto/theme";
import type { CatalogEntry } from "@/modules/development/catalog/entry";

const textStyleNames = Object.keys(textStyles);
function TypographySection() {
  return (
    <>
      <Stack gap={3}>
        {textStyleNames.map((name) => (
          <Flex key={name} gap={4} align="baseline" wrap="wrap">
            <Code minW="120px">{name}</Code>
            <Text textStyle={name}>Kacto CRM — gateway de mensagens</Text>
          </Flex>
        ))}
      </Stack>
    </>
  );
}

const sizes = [
  "2xs",
  "xs",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
] as const;
function TypographyDoc() {
  return (
    <Stack gap={6}>
      <TypographySection />
      <Stack gap={2}>
        <Heading as="h2" textStyle="title">
          Escala de tamanhos
        </Heading>
        {sizes.map((size) => (
          <Flex key={size} gap={4} align="baseline" wrap="wrap">
            <Code minW="120px">{size}</Code>
            <Text fontSize={size}>Conversas em atendimento</Text>
          </Flex>
        ))}
      </Stack>
    </Stack>
  );
}

export default {
  id: "typography",
  title: "Tipografia",
  group: "fundamentos",
  components: ["Tipografia"],
  description: "Use textStyle para manter a hierarquia e a escala do tema.",
  rule: "Confira a leitura nos três tamanhos de texto do painel.",
  avoid:
    "Evite reduzir a fonte para acomodar uma tradução. Permita a quebra do texto e teste a ampliação.",
  order: 0,
  Doc: TypographyDoc,
  Preview: TypographySection,
} satisfies CatalogEntry;
