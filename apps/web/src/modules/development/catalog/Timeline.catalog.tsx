import { Box, HStack, Stack, Text } from "@chakra-ui/react";
import { LanguageFlag } from "@/design-system/media/LanguageFlag";
import { Timeline } from "@/design-system/data/Timeline";
import { StyleguideLabel } from "@/modules/development/catalog/StyleguideLabel";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

/** Fixed days around now, so "Hoje" and "Ontem" always show. */
const NOW = Date.now();
const HOUR = 3_600_000;
const TIMELINE_ITEMS = [
  {
    id: "t1",
    at: new Date(NOW - HOUR).toISOString(),
    content: "Moveu para Proposta",
    meta: "Demo User",
  },
  {
    id: "t2",
    at: new Date(NOW - 26 * HOUR).toISOString(),
    content: "Criou o negócio",
    meta: "SDR Bot",
    tone: "status.info.fg",
  },
  {
    id: "t3",
    at: new Date(NOW - 80 * HOUR).toISOString(),
    content: "Importado de uma planilha",
  },
];

function TimelineAndFlags() {
  return (
    <Stack gap={3}>
      <StyleguideLabel>Linha do tempo e bandeiras de idioma</StyleguideLabel>
      <Box maxW="480px">
        <Timeline items={TIMELINE_ITEMS} />
      </Box>
      <HStack gap={3}>
        {["pt-BR", "en", "es"].map((language) => (
          <HStack key={language} gap={1.5}>
            <LanguageFlag language={language} />
            <Text fontSize="sm">{language}</Text>
          </HStack>
        ))}
      </HStack>
    </Stack>
  );
}

const History = editable(Timeline, {
  items: { items: { content: "text", meta: "text" } },
});

const Flag = editable(LanguageFlag, { language: ["pt-BR", "en", "es"] });

export default {
  preview: "block",
  example: sample("Timeline · props", () => <History items={TIMELINE_ITEMS} />),
  variants: [
    sample("Bandeira de idioma", () => <Flag language="pt-BR" />),

    sample("Evento com detalhes", () => (
      <History
        items={[
          {
            ...TIMELINE_ITEMS[0]!,
            content: "Nota adicionada",
            detail: (
              <Text fontSize="sm">Enviar a proposta na segunda-feira.</Text>
            ),
          },
        ]}
      />
    )),
    sample("Evento único", () => (
      <History items={TIMELINE_ITEMS.slice(0, 1)} />
    )),
  ],
  id: "timeline",
  title: "Histórico e idiomas",
  group: "dados",
  components: ["Timeline", "LanguageFlag"],
  description: "Eventos agrupados por dia e identificação de idioma.",
  rule: "Forneça instantes completos à linha do tempo. Use detail para textos longos sob o evento e o código do idioma para a bandeira.",
  avoid:
    "Para comparar linhas ou fazer seleção em lote, use DataTable. Reserve a linha do tempo para uma sequência cronológica.",
  order: 108,
  Preview: TimelineAndFlags,
} satisfies CatalogEntry;
