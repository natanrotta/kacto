import { useState } from "react";
import { Tabs } from "@chakra-ui/react";
import { editable, sample, type CatalogEntry } from "./entry";
import {
  FiUsers,
  FiGrid,
  FiKanban,
  FiPackage,
  FiSettings,
  FiUser,
} from "@/design-system/foundations/icons";
import { SectionSidebar } from "@/design-system/navigation/SectionSidebar";

const sections = [
  {
    value: "profile",
    icon: FiUser,
    label: "Perfil",
    hint: "Nome, avatar e senha",
  },
  {
    value: "preferences",
    icon: FiSettings,
    label: "Preferências",
    hint: "Tema, texto e idioma",
  },
  {
    value: "team",
    icon: FiUsers,
    label: "Equipe",
    hint: "Pessoas e módulos",
  },
];

const modules = [
  { value: "all", icon: FiGrid, label: "Todos", hint: "48 modelos" },
  {
    value: "kits",
    icon: FiPackage,
    label: "Kits por processo",
    hint: "18 modelos",
  },
  { value: "pipeline", icon: FiKanban, label: "Pipelines", hint: "30 modelos" },
];

function SidebarExample({
  heading = "Sua conta",
  marketplace = false,
  grouped = false,
}: {
  heading?: string;
  marketplace?: boolean;
  grouped?: boolean;
}) {
  const [section, setSection] = useState("profile");
  const [kind, setKind] = useState("kits");
  return marketplace ? (
    <Tabs.Root
      unstyled
      orientation="vertical"
      value={kind}
      onValueChange={({ value }) => setKind(value)}
    >
      <SectionSidebar
        tabs
        label={heading}
        dataCy="example-marketplace"
        value={kind}
        items={modules}
      />
    </Tabs.Root>
  ) : (
    <SectionSidebar
      label={heading}
      dataCy="example-settings"
      value={section}
      grouping={
        grouped
          ? {
              collapseLabel: "Recolher todos",
              groups: [
                {
                  id: "account",
                  label: "Conta",
                  icon: FiSettings,
                  values: ["profile", "preferences"],
                },
                {
                  id: "people",
                  label: "Pessoas",
                  icon: FiUsers,
                  values: ["team"],
                },
              ],
            }
          : undefined
      }
      items={sections}
      onChange={setSection}
    />
  );
}

const Example = editable(SidebarExample, { heading: "text" });

export default {
  id: "section-sidebar",
  title: "Barra lateral de seções",
  group: "navegacao",
  order: 192,
  components: ["SectionSidebar", "SectionSidebarGroups"],
  description: "Navegação das Configurações e dos módulos do Marketplace.",
  rule: "Use um ícone e um título curto por item. Na segunda linha, descreva o conteúdo ou indique quantos modelos correspondem aos filtros. Em menus longos, use grupos com ícones. Expanda o grupo da página atual, permita manter vários abertos e ofereça Recolher todos. No celular, os grupos e os itens ficam em fileiras horizontais.",
  avoid:
    "Evite redimensionar os ícones e o texto na transição, navegar ao abrir um grupo, aplicar outra cor ao item selecionado ou mover a lista de seções junto com o conteúdo.",
  Preview: SidebarExample,
  example: sample("Configurações", () => <Example heading="Sua conta" />),
  variants: [
    sample("Grupos recolhíveis", () => <Example heading="Seções" grouped />),
    sample("Marketplace", () => <Example heading="Módulos" marketplace />),
  ],
  states: [],
} satisfies CatalogEntry;
