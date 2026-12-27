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
import { UnreadDot } from "./UnreadDot";

function Identity() {
  return (
    <Box px="6" pt="6">
      <PageHeader
        title="Pingo"
        leading={<BrandMark decorative />}
        actions={<AppVersion />}
      />
      <Flex position="relative" boxSize="10" borderRadius="lg" bg="bg.backdrop">
        <UnreadDot />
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
        title="Dispositivos"
        description="Gerencie as conexões da sua equipe."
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
    "UnreadDot",
    "ShellFrame",
    "CornerStack",
    "BulkProgress",
  ],
  description: "Cabeçalho, versão e indicador de leitura do painel.",
  rule: "ShellFrame organiza a navegação. Use CornerStack para o progresso de tarefas em segundo plano. BulkProgress depende da sessão e dos eventos ao vivo.",
  Preview: Identity,
} satisfies CatalogEntry;
