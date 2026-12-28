import { Box, Flex } from "@chakra-ui/react";
import { ACCOUNT_THEMES } from "@pingo/shared-types";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/shared/components/catalog/entry";
import { PageHeader } from "../ui/PageHeader";
import { AppVersion } from "./AppVersion";
import { BrandHeader } from "./BrandHeader";
import { BrandMark } from "./BrandMark";
import { NavCount } from "./NavCount";
import { FiMessageCircle } from "../icons";

function Identity() {
  return (
    <Box px="6" pt="6">
      <PageHeader
        title="Pingo"
        leading={<BrandMark decorative />}
        actions={<AppVersion />}
      />
      <Flex
        position="relative"
        boxSize="10"
        align="center"
        justify="center"
        color="text.onInk"
        borderRadius="lg"
        bg="bg.ink"
      >
        <FiMessageCircle />
        <NavCount count={4} />
      </Flex>
    </Box>
  );
}

const MenuBrand = editable(BrandHeader, {
  displayName: "text",
  theme: ACCOUNT_THEMES,
});
const Header = editable(PageHeader, { title: "text", description: "text" });
function HeadingExample({ brand = false }: { brand?: boolean }) {
  return (
    <Box px="6" pt="6">
      <Header
        title="Configurações"
        description="Seu perfil e os recursos da conta."
        leading={brand ? <BrandMark decorative /> : undefined}
      />
    </Box>
  );
}

export default {
  preview: "block",
  example: sample("PageHeader · props", () => <HeadingExample />),
  variants: [
    sample("Com marca", () => <HeadingExample brand />),
    sample("Marca no menu da conta", () => (
      <Box w="248px" borderTopRadius="xl" overflow="hidden">
        <MenuBrand displayName="Estúdio Aurora" theme="jade" logo={null} />
      </Box>
    )),
  ],
  id: "shell",
  title: "Marca e estrutura",
  group: "layout",
  order: 190,
  components: [
    "PageHeader",
    "AppVersion",
    "BrandHeader",
    "BrandMark",
    "NavCount",
    "ShellFrame",
    "CornerStack",
    "BulkProgress",
  ],
  description: "Cabeçalho, marca e versão do painel.",
  rule: "ShellFrame organiza a navegação. Conversas usa NavCount e Ações da IA usa UnreadDot para pendências. Use CornerStack para o progresso de tarefas em segundo plano. BulkProgress depende da sessão e dos eventos ao vivo.",
  Preview: Identity,
} satisfies CatalogEntry;
