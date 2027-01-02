import { useChangeLanguage } from "@/modules/auth";
import { useState } from "react";
import { Flex, Stack } from "@chakra-ui/react";
import { FiEdit2 } from "@/design-system/foundations/icons";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { InlineSelect } from "@/design-system/forms/InlineSelect";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { ProgressBar } from "@/design-system/feedback/ProgressBar";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { CopyButton } from "@/design-system/actions/CopyButton";
import { SaveButton } from "@/design-system/actions/SaveButton";
import { ColorModeToggle } from "@/design-system/actions/ColorModeToggle";
import { LanguageSelector } from "@/design-system/navigation/LanguageSelector";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

function ControlSection() {
  const [search, setSearch] = useState("");
  const [device, setDevice] = useState("official");
  return (
    <>
      <Stack gap={6}>
        <FilterBar searchValue={search} onSearchChange={setSearch} />
        <FilterBar
          searchValue=""
          onSearchChange={() => {}}
          trailing={
            <InlineSelect
              ariaLabel="Dispositivo"
              value={device}
              onChange={setDevice}
              options={[
                { value: "all", label: "Todos" },
                {
                  value: "sales",
                  label: "Vendas",
                  icon: <DeviceTypeIcon type="WHATSAPP" />,
                },
                {
                  value: "official",
                  label: "Atendimento",
                  icon: <DeviceTypeIcon type="WHATSAPP_OFFICIAL" />,
                },
              ]}
            />
          }
        />
        <ProgressBar value={0.4} ariaLabel="Progresso" />
        <Flex gap={4} align="center" wrap="wrap">
          <ActionMenu
            items={[{ label: "Editar", icon: FiEdit2, onClick: () => {} }]}
          />
          <CopyButton value="valor" ariaLabel="Copiar valor" />
          <SaveButton isDirty isSaving={false} onClick={() => {}} />
          <SaveButton isDirty={false} isSaving={false} onClick={() => {}} />
          <ColorModeToggle />
          <ColorModeToggle shape="pill" />
          <LanguageExample />
        </Flex>
      </Stack>
    </>
  );
}

const Save = editable(SaveButton, {
  label: "text",
  isDirty: true,
  isSaving: false,
  disabled: false,
});
function SaveAction({ saving = false }: { saving?: boolean }) {
  const [saved, set] = useState(false);
  return (
    <Save
      isDirty={!saved}
      isSaving={saving}
      onClick={() => set(true)}
      label={saved ? "Salvo" : "Salvar"}
    />
  );
}
const Menu = editable(ActionMenu, {
  items: { items: { label: "text", isDanger: false, isDisabled: false } },
  triggerLabel: "text",
  portalled: true,
  disabled: false,
});
function MenuExample() {
  const [selected, set] = useState("");
  return (
    <Flex align="center" gap="2">
      <Menu
        triggerLabel="Ações"
        items={[
          { label: "Editar", onClick: () => set("Editando") },
          {
            label: "Arquivar",
            isDanger: true,
            onClick: () => set("Arquivado"),
          },
        ]}
      />
      {selected}
    </Flex>
  );
}
const Copy = editable(CopyButton, { value: "text", ariaLabel: "text" });

const Mode = editable(ColorModeToggle, {
  shape: ["rounded", "pill", "labeled"],
});
const Language = editable(
  LanguageSelector,
  {
    language: ["pt-BR", "en", "es"],
    languages: { items: { code: "text", label: "text" } },
  },
  { bind: { language: "changeLanguage" } },
);

function LanguageExample() {
  // Reuse the app's choices without writing the demo selection to the profile.
  const { language: current, languages } = useChangeLanguage();
  const [language, setLanguage] = useState(current);
  return (
    <Language
      language={language}
      languages={languages}
      changeLanguage={async (next) => setLanguage(next)}
    />
  );
}

const Format = editable(
  InlineSelect,
  {
    value: ["text", "image"],
    options: { items: { label: "text" } },
  },
  { bind: { value: "onChange" } },
);

function FormatExample() {
  const [value, setValue] = useState("image");
  return (
    <Format
      ariaLabel="Formato"
      value={value}
      onChange={setValue}
      options={[
        { value: "text", label: "Texto" },
        { value: "image", label: "Imagem" },
      ]}
    />
  );
}

export default {
  example: sample("ActionMenu · props", () => <MenuExample />),
  variants: [
    sample("Seletor de idioma", () => <LanguageExample />),
    sample("Seletor de tema", () => <Mode shape="rounded" />),
    sample("Seleção em linha", () => <FormatExample />),
    sample("Botão salvar", () => <SaveAction />),
    sample("Copiar", () => <Copy value="kacto" ariaLabel="Copiar nome" />),
  ],
  states: [sample("Salvando", () => <SaveAction saving />)],
  id: "controls",
  title: "Controles",
  group: "acoes",
  components: [
    "ActionMenu",
    "CopyButton",
    "SaveButton",
    "ColorModeToggle",
    "LanguageSelector",
    "InlineSelect",
  ],
  description: "Ações de contexto, cópia, salvamento e preferências.",
  rule: "Nomeie o menu pela entidade. Em um diálogo, use portalled={false} para mantê-lo dentro da área de foco. Use triggerRef para devolver o foco depois de uma edição na linha. Desabilite o salvamento quando não houver mudanças.",
  avoid:
    "Para iniciar uma operação, use Button. Reserve campos de seleção para valores ou escolhas persistentes.",
  order: 80,
  Preview: ControlSection,
} satisfies CatalogEntry;
