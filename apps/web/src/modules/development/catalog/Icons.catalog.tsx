import { useState } from "react";
import { SimpleGrid, Stack, Text } from "@chakra-ui/react";
import type { CatalogEntry } from "./entry";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import * as icons from "@/design-system/foundations/icons/index";

function Icons() {
  const [search, setSearch] = useState("");
  return (
    <Stack gap="4">
      <FilterBar
        searchPlaceholder="Buscar ícone"
        searchValue={search}
        onSearchChange={setSearch}
      />
      <SimpleGrid minChildWidth="130px" gap="3">
        {Object.entries(icons)
          .filter(([name]) => name.toLowerCase().includes(search.toLowerCase()))
          .map(([name, Glyph]) =>
            typeof Glyph === "string" ? null : (
              <Stack key={name} align="center" p="2">
                <Glyph aria-hidden />
                <Text textStyle="caption" overflowWrap="anywhere">
                  {name}
                </Text>
              </Stack>
            ),
          )}
      </SimpleGrid>
    </Stack>
  );
}
export default {
  id: "icons",
  title: "Ícones",
  group: "fundamentos",
  avoid:
    "Evite depender de um glifo para dar nome ao controle. Adicione rótulo visível ou nome acessível no botão.",
  order: 200,
  components: ["icons"],
  description: "Biblioteca de ícones do Kacto CRM.",
  rule: "Importe o ícone de @/design-system/foundations/icons e dê um nome acessível ao botão que contém apenas um símbolo.",
  Preview: Icons,
} satisfies CatalogEntry;
