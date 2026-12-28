import { SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { SectionCard } from "@/design-system/layout/SectionCard";
import { InfoRow } from "@/design-system/data/InfoRow";
import { CopyButton } from "@/design-system/actions/CopyButton";
import { StyleguideLabel } from "@/modules/development/catalog/StyleguideLabel";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

function CardSection() {
  return (
    <>
      <Stack gap={6}>
        <SimpleGrid columns={{ base: 1, md: 2 }} gap={4}>
          {(["default", "sunken"] as const).map((variant) => (
            <SectionCard key={variant} variant={variant} p={4}>
              <Text textStyle="label">SectionCard</Text>
              <StyleguideLabel>{variant}</StyleguideLabel>
            </SectionCard>
          ))}
        </SimpleGrid>
        <SimpleGrid columns={{ base: 1, md: 2 }} gap={4}>
          <SectionCard p={4}>
            <Stack gap={3}>
              <InfoRow label="Número" value="+55 11 99999-0000" />
              <InfoRow
                label="Token"
                value="pgo_ab12…cd34"
                action={
                  <CopyButton value="pgo_ab12cd34" ariaLabel="Copiar token" />
                }
              />
            </Stack>
          </SectionCard>
        </SimpleGrid>
      </Stack>
    </>
  );
}

const Card = editable(SectionCard, {
  variant: ["default", "sunken"],
  isInteractive: false,
  animateOnMount: true,
});
const Row = editable(InfoRow, { label: "text", value: "text" });

export default {
  preview: "block",
  example: sample("SectionCard · props", () => (
    <Card variant="default" p={4}>
      <Row label="Nome" value="Ana Souza" />
    </Card>
  )),
  variants: [
    sample("Rebaixado", () => (
      <Card variant="sunken" p={4}>
        <Row label="Número" value="+55 11 99999 0000" />
      </Card>
    )),
    sample("Com ação", () => (
      <Row
        label="Identificador"
        value="contato_123"
        action={
          <CopyButton value="contato_123" ariaLabel="Copiar identificador" />
        }
      />
    )),
  ],
  id: "cards",
  title: "Cards",
  group: "layout",
  components: ["SectionCard", "InfoRow"],
  description: "Superfícies de conteúdo e pares de rótulo e valor.",
  rule: "Use a variante sunken para uma área interna e InfoRow para os valores somente de leitura.",
  avoid:
    "Evite cartões dentro de cartões. Para dados comparáveis em colunas, prefira DataTable.",
  order: 60,
  Preview: CardSection,
} satisfies CatalogEntry;
