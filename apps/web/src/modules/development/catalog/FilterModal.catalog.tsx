import { useState } from "react";
import { Button } from "@chakra-ui/react";
import { FormField } from "@/design-system/forms/FormField";
import { FilterModal } from "@/design-system/overlays/FilterModal";
import { editable, sample, type CatalogEntry } from "./entry";

const DialogExample = editable(FilterModal, {
  title: "text",
  description: "text",
});
function Example() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [draft, setDraft] = useState("");
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setDraft(name);
          setOpen(true);
        }}
      >
        Filtros{name ? " · " + name : ""}
      </Button>
      <DialogExample
        title="Filtros"
        description="Escolha os eventos da agenda."
        isOpen={open}
        onClose={() => setOpen(false)}
        onClear={() => setDraft("")}
        onPrimaryAction={() => {
          setName(draft);
          setOpen(false);
        }}
      >
        <FormField
          label="Título"
          value={draft}
          onChange={setDraft}
          placeholder="Ex. Reunião de alinhamento"
        />
      </DialogExample>
    </>
  );
}
export default {
  id: "filter-modal",
  title: "Modal de filtros",
  group: "sobreposicoes",
  components: ["FilterModal"],
  description: "Reúne os filtros de uma visão sem deslocar o conteúdo da tela.",
  rule: "Use para abrir conjuntos de filtros. Edite um rascunho e aplique as escolhas juntas. Cancelar e Escape preservam os filtros ativos.",
  avoid:
    "Evite expandir linhas de filtros no conteúdo da página ou abrir uma gaveta. Mantenha atalhos individuais na barra de ferramentas.",
  order: 270,
  example: sample("Aplicar e limpar filtros", () => <Example />),
  variants: [],
  Preview: Example,
} satisfies CatalogEntry;
