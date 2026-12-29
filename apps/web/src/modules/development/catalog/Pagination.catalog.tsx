import { useState } from "react";
import { Stack, Text } from "@chakra-ui/react";
import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { Pagination } from "@/design-system/navigation/Pagination";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { LoadMoreButton } from "@/design-system/feedback/LoadMoreButton";
import { editable, sample, type CatalogEntry } from "./entry";

const Pages = editable(Pagination, {
  page: { min: 1, max: 3, step: 1 },
  previousLabel: "text",
  nextLabel: "text",
});
const Footer = editable(LoadMoreFooter, { failed: true, isLoading: true });
const More = editable(LoadMoreButton, { failed: true, loading: true });
function Numbered() {
  const [page, setPage] = useState(1);
  return (
    <Pages
      page={page}
      totalPages={3}
      previousLabel="Anterior"
      nextLabel="Próxima"
      onChange={setPage}
    />
  );
}
function Scrolling({ error = false }: { error?: boolean }) {
  const [count, setCount] = useState(INFINITE_PAGE_SIZE);
  const [failed, setFailed] = useState(error);
  return (
    <Stack maxH="240px" overflowY="auto" tabIndex={0} aria-label="Resultados">
      {Array.from({ length: count }, (_, i) => (
        <Text key={i}>Resultado {i + 1}</Text>
      ))}
      {count < 41 ? (
        <Footer
          key={count}
          failed={failed}
          isLoading={false}
          onLoadMore={() => {
            setFailed(false);
            setCount((n) => Math.min(n + INFINITE_PAGE_SIZE, 41));
          }}
        />
      ) : (
        <Text role="status">41 de 41</Text>
      )}
    </Stack>
  );
}
function Examples() {
  return (
    <Stack>
      <Numbered />
      <Scrolling />
    </Stack>
  );
}
export default {
  id: "pagination",
  title: "Paginação e rolagem infinita",
  group: "dados",
  order: 210,
  components: ["Pagination", "LoadMoreFooter", "LoadMoreButton"],
  description:
    "Navegação por página e carregamento de 20 em 20 com recuperação de erro.",
  rule: "Use Pagination para retornar a uma página específica. Em InfiniteScroll, mantenha o botão LoadMore acessível pelo teclado e preserve os resultados após falha.",
  avoid: "Evite paginação automática quando o rodapé contém ações importantes.",
  Preview: Examples,
  example: sample("Pagination", () => <Numbered />),
  variants: [sample("InfiniteScroll", () => <Scrolling />)],
  states: [
    sample("Falha e nova tentativa", () => <Scrolling error />),
    sample("Carregando", () => (
      <More failed={false} loading onLoadMore={() => {}} />
    )),
  ],
} satisfies CatalogEntry;
