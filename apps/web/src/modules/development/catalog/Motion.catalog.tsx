import { useRef, useState } from "react";
import { Box, Button, Flex, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { FiGrid, FiInbox } from "@/design-system/foundations/icons";
import { NumberField } from "@/design-system/forms/NumberField";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { PageIconTile } from "@/design-system/layout/PageIconTile";
import { useCascade } from "@/design-system/motion";
import { StyleguideLabel } from "@/modules/development/catalog/StyleguideLabel";
import type { CatalogEntry } from "@/modules/development/catalog/entry";

const CASCADE_ITEMS = [
  "Primeiro",
  "Segundo",
  "Terceiro",
  "Quarto",
  "Quinto",
  "Sexto",
  "Sétimo",
  "Oitavo",
];

/**
 * A static page icon, a replayable cascade and both sizes of the
 * empty state illustration. The sliding indicators live with their components
 * (tabs, segmented control). All of it stands still under reduced motion.
 */
function MotionSection({ count = 4 }: { count?: number }) {
  const [round, setRound] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  useCascade(listRef, `${count}-${round}`, (root) => root.children);

  return (
    <>
      <Stack gap={6}>
        <Flex gap={6} align="flex-start" wrap="wrap">
          <Stack gap={2}>
            <StyleguideLabel>Tile da página</StyleguideLabel>
            <PageIconTile icon={FiGrid} />
          </Stack>
          <Stack gap={2} flex="1" minW="240px">
            <Flex align="center" justify="space-between" gap={3}>
              <StyleguideLabel>Cascata (≤ 350 ms)</StyleguideLabel>
              <Button
                size="xs"
                variant="outline"
                onClick={() => setRound((value) => value + 1)}
                data-cy="styleguide-motion-replay"
              >
                Repetir
              </Button>
            </Flex>
            <Stack ref={listRef} gap={2}>
              {CASCADE_ITEMS.slice(0, count).map((item) => (
                <Box
                  key={item}
                  px={3}
                  py={2}
                  borderRadius="md"
                  borderWidth="1px"
                  borderColor="border.subtle"
                  bg="bg.surface"
                >
                  <Text fontSize="sm">{item}</Text>
                </Box>
              ))}
            </Stack>
          </Stack>
        </Flex>
        <SimpleGrid columns={{ base: 1, md: 2 }} gap={6}>
          <EmptyState
            icon={FiInbox}
            title="Nada por aqui ainda"
            description="O estado vazio respira, gira e brilha devagar."
            actionLabel="Criar"
            onAction={() => {}}
          />
          <EmptyState
            title="Nenhum resultado"
            description="A versão compacta, para um filtro sem resultado."
            actionLabel="Limpar filtros"
            onAction={() => {}}
            size="sm"
          />
        </SimpleGrid>
      </Stack>
    </>
  );
}

function MotionDoc() {
  const [count, setCount] = useState(4);
  return (
    <Stack gap={4}>
      <NumberField
        label="Itens na cascata"
        min={1}
        max={CASCADE_ITEMS.length}
        value={count}
        onChange={(value) =>
          setCount(
            Math.max(1, Math.min(CASCADE_ITEMS.length, Math.round(value))),
          )
        }
      />
      <MotionSection count={count} />
    </Stack>
  );
}

export default {
  Doc: MotionDoc,
  id: "motion",
  title: "Movimento",
  group: "fundamentos",
  components: ["PageTransition"],
  description: "Entrada das páginas, cascata da lista e estados vazios.",
  rule: "Mostre o conteúdo em cache sem repetir a entrada. Abra a estrutura imediatamente. Mostre o esqueleto de cada região sem dados por pelo menos 280 ms. Só a importação do código espera 150 ms antes de exibir o esqueleto. Em uma região que muda de consulta, use requestKey para cancelar a espera anterior. Ao filtrar no mesmo contexto, mantenha os dados anteriores visíveis. Respeite a preferência por movimento reduzido.",
  avoid:
    "Evite animar cada atualização de dados. Prefira uma entrada por mudança de contexto e respeite a preferência de movimento.",
  order: 90,
  Preview: MotionSection,
} satisfies CatalogEntry;
