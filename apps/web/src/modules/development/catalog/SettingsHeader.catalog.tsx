import { useState } from "react";
import { Button, Text } from "@chakra-ui/react";
import {
  SETTINGS_SECTIONS,
  type SettingsSectionKey,
} from "@/shared/constants/settings";
import { editable, sample, type CatalogEntry } from "./entry";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import { FiFilter, FiPlus } from "@/design-system/foundations/icons";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { Panel } from "@/design-system/layout/Panel";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { SearchEmptyState } from "@/design-system/feedback/EmptyState";

function SettingsExample({
  section = "devices",
  action = "Novo dispositivo",
  secondary = "",
  initialSearch = "",
}: {
  section?: SettingsSectionKey;
  action?: string;
  secondary?: string;
  initialSearch?: string;
}) {
  const [search, setSearch] = useState(initialSearch);
  const name = "Atendimento";
  return (
    <>
      <SettingsHeader section={section}>
        {secondary && (
          <Button size="sm" variant="outline">
            {secondary}
          </Button>
        )}
        <Button size="sm">
          <FiPlus />
          {action}
        </Button>
      </SettingsHeader>
      <Panel>
        <PanelToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Buscar por nome"
        />
        {name.toLowerCase().includes(search.toLowerCase().trim()) ? (
          <Text p="4" textStyle="label">
            {name}
          </Text>
        ) : (
          <SearchEmptyState
            title="Nenhum resultado"
            onClear={() => setSearch("")}
          />
        )}
      </Panel>
    </>
  );
}

function TypeFilter({ label }: { label: string }) {
  const [type, setType] = useState("contact");
  return (
    <Panel>
      <PanelToolbar>
        <FilterMenu
          label={label}
          icon={FiFilter}
          value={type}
          options={[
            { value: "contact", label: "Contatos" },
            { value: "deal", label: "Negócios" },
          ]}
          onChange={setType}
        />
      </PanelToolbar>
    </Panel>
  );
}

const FilterOnly = editable(TypeFilter, { label: "text" });
const Example = editable(SettingsExample, {
  section: SETTINGS_SECTIONS,
  action: "text",
  secondary: "text",
});

export default {
  id: "settings",
  title: "Configurações",
  group: "layout",
  order: 191,
  preview: "block",
  components: ["SettingsHeader", "PanelToolbar"],
  description: "Cabeçalho da aba, ações da conta e filtros da lista.",
  rule: "Use o título e a descrição da navegação. Agrupe as ações à direita, com a principal por último. Dentro do painel, posicione a busca e os filtros à esquerda e o modo de exibição à direita. Omita a busca quando a lista aceitar apenas filtros.",
  avoid: "Evite repetir o botão principal dentro da lista ou do estado vazio.",
  Preview: SettingsExample,
  example: sample("Dispositivos", () => (
    <Example section="devices" action="Novo dispositivo" />
  )),
  variants: [
    sample("Filtro obrigatório sem busca", () => (
      <FilterOnly label="Tipo de item" />
    )),
    sample("Com ação secundária", () => (
      <Example section="templates" secondary="Regras" action="Novo modelo" />
    )),
  ],
  states: [
    sample("Busca sem resultados", () => (
      <Example
        section="custom-fields"
        action="Novo modelo"
        initialSearch="Proposta"
      />
    )),
  ],
} satisfies CatalogEntry;
