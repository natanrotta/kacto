import { useState } from "react";
import { Button, Text } from "@chakra-ui/react";
import {
  SETTINGS_SECTIONS,
  type SettingsSectionKey,
} from "@/shared/constants/settings";
import { editable, sample, type CatalogEntry } from "./entry";
import { DayRangeFilterMenu } from "@/design-system/navigation/DayRangeFilterMenu";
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
  const [search, setSearch] = useState("");
  const [days, setDays] = useState<{ from: string | null; to: string | null }>({
    from: null,
    to: null,
  });
  return (
    <Panel>
      <PanelToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Buscar na lixeira"
      >
        <DayRangeFilterMenu
          label="Excluído em"
          singleDayOnStart
          {...days}
          onChange={(from, to) =>
            setDays({ from: from || null, to: to || null })
          }
          onClear={() => setDays({ from: null, to: null })}
        />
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

const TrashFilters = editable(TypeFilter, { label: "text" });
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
  rule: "Use o título e a descrição da navegação. Agrupe as ações à direita, com a principal por último. Dentro do painel, posicione a busca e os filtros à esquerda e o modo de exibição à direita. As ações da seleção ficam na barra flutuante do rodapé.",
  avoid: "Evite repetir o botão principal dentro da lista ou do estado vazio.",
  Preview: SettingsExample,
  example: sample("Dispositivos", () => (
    <Example section="devices" action="Novo dispositivo" />
  )),
  variants: [
    sample("Busca, data de exclusão e tipo", () => (
      <TrashFilters label="Tipo de item" />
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
