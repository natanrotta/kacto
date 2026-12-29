import { Button, SimpleGrid, Stack } from "@chakra-ui/react";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Notice } from "@/design-system/feedback/Notice";
import { EntityCardSkeleton } from "@/modules/pipeline";
import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";
import { FilterBarSkeleton } from "@/app/router/FilterBarSkeleton";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

function StateSection() {
  return (
    <>
      <Stack gap={2} mb={4}>
        <Notice title="Aviso">Algo que pede atenção.</Notice>
        <Notice tone="error" title="Erro">
          Algo que parou de funcionar.
        </Notice>
        <Notice
          tone="error"
          title="Com ação"
          action={
            <Button size="sm" flexShrink={0}>
              Reconectar
            </Button>
          }
        >
          Algo que um clique resolve.
        </Notice>
        <Notice tone="info">Uma informação útil.</Notice>
      </Stack>
      <SimpleGrid columns={{ base: 1, md: 2 }} gap={6}>
        <EmptyState
          title="Nenhum dispositivo"
          description="Crie o primeiro para começar a enviar mensagens."
          actionLabel="Adicionar"
          onAction={() => {}}
        />
        <Stack gap={4}>
          <FilterBarSkeleton />
          <EntityCardSkeleton />
          <SectionCardSkeleton lines={2} />
        </Stack>
      </SimpleGrid>
    </>
  );
}

const Alert = editable(Notice, {
  title: "text",
  children: "text",
  tone: ["info", "warning", "error"],
});
const Card = editable(SectionCardSkeleton, { lines: { min: 1, max: 12 } });
function Placeholders({
  count,
  kind,
}: {
  count: number;
  kind: "filters" | "cards";
}) {
  return (
    <Stack>
      {Array.from({ length: count }, (_, index) =>
        kind === "filters" ? (
          <FilterBarSkeleton key={index} />
        ) : (
          <EntityCardSkeleton key={index} />
        ),
      )}
    </Stack>
  );
}
const Loading = editable(
  Placeholders,
  { count: { min: 1, max: 12 } },
  { scenario: true },
);

export default {
  preview: "block",
  example: sample("Notice · props", () => (
    <Alert tone="info" title="Importação">
      Você pode continuar usando o painel.
    </Alert>
  )),
  variants: [
    sample("Carregando seção", () => <Card lines={3} />),
    sample("Carregando filtros", () => <Loading kind="filters" count={1} />),
    sample("Carregando cartões", () => <Loading kind="cards" count={2} />),

    sample("Atenção", () => (
      <Alert tone="warning" title="Limite próximo">
        Restam 10 envios.
      </Alert>
    )),
  ],
  states: [
    sample("Erro", () => (
      <Alert tone="error" title="Sem conexão">
        Tente novamente em instantes.
      </Alert>
    )),
  ],
  id: "states",
  title: "Estados",
  group: "feedback",
  components: [
    "Notice",
    "FilterBarSkeleton",
    "EntityCardSkeleton",
    "SectionCardSkeleton",
  ],
  description: "Avisos, erros e carregamento.",
  rule: "Separe falta de dados de falha na consulta. Ofereça a próxima ação possível.",
  avoid:
    "Para confirmar uma decisão irreversível, use ConfirmDialog. Um aviso informativo não deve prender o foco.",
  order: 70,
  Preview: StateSection,
} satisfies CatalogEntry;
