import { editable, sample, type CatalogEntry } from "./entry";
import { FiFileText, FiSmartphone } from "@/design-system/foundations/icons";
import { EmptyState, SearchEmptyState } from "@/design-system/feedback/EmptyState";
import { Panel } from "@/design-system/layout/Panel";

const Empty = editable(EmptyState, {
  title: "text",
  description: "text",
  size: ["xs", "sm", "md", "lg"],
});
const Search = editable(SearchEmptyState, {
  title: "text",
  size: ["xs", "sm"],
});

function FirstUse() {
  return (
    <Panel>
      <Empty
        icon={FiSmartphone}
        title="Nenhum dispositivo ainda"
        description="Conecte um canal para começar a receber mensagens."
        size="md"
      />
    </Panel>
  );
}

export default {
  id: "empty-state",
  title: "Estado vazio",
  group: "feedback",
  order: 71,
  preview: "block",
  components: ["EmptyState", "SearchEmptyState"],
  description: "Listas sem dados, primeira utilização e buscas sem resultados.",
  rule: "Indique o que falta e como começar. Use md em painéis, lg na página inteira, sm em buscas e xs em espaços pequenos ou repetidos. Mantenha uma única ação para cada tarefa.",
  avoid:
    "Para falhas na consulta, use RetryNotice. Durante o carregamento, use um esqueleto.",
  Preview: FirstUse,
  example: sample("Primeiro acesso", () => <FirstUse />),
  variants: [
    sample("Com ação", () => (
      <Empty
        icon={FiFileText}
        title="Nenhum documento"
        description="Envie o primeiro arquivo da sua base de conhecimento."
        actionLabel="Enviar arquivo"
        onAction={() => {}}
        size="md"
      />
    )),
    sample("Coluna compacta", () => (
      <Empty title="Nenhum negócio nesta etapa" size="xs" />
    )),
  ],
  states: [
    sample("Busca sem resultados", () => (
      <Search title="Nenhum resultado" size="sm" onClear={() => {}} />
    )),
  ],
} satisfies CatalogEntry;
