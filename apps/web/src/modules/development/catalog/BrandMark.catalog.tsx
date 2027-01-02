import { Box, Flex } from "@chakra-ui/react";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";
import { PageHeader } from "@/design-system/layout/PageHeader";
import { AppVersion } from "@/app/layout/AppVersion";
import { BrandMark } from "@/design-system/media/BrandMark";
import { NavCount } from "@/app/layout/NavCount";
import { FiMessageCircle } from "@/design-system/foundations/icons";

function Identity() {
  return (
    <Box px="6" pt="6">
      <PageHeader
        title="Kacto CRM"
        leading={<BrandMark decorative />}
        actions={<AppVersion />}
      />
      <Flex
        boxSize="10"
        align="center"
        justify="center"
        color="text.onInk"
        borderRadius="lg"
        bg="bg.ink"
      >
        <NavCount icon={FiMessageCircle} count={4} />
      </Flex>
    </Box>
  );
}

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

const Counter = editable(NavCount, { count: { min: 0, max: 999 } });

export default {
  preview: "block",
  example: sample("PageHeader · props", () => <HeadingExample />),
  variants: [
    sample("Pendências na navegação", () => (
      <Flex
        align="center"
        justify="center"
        boxSize="10"
        color="text.onInk"
        bg="bg.ink"
        borderRadius="lg"
      >
        <Counter icon={FiMessageCircle} count={4} />
      </Flex>
    )),

    sample("Com marca", () => <HeadingExample brand />),
  ],
  id: "shell",
  title: "Marca e estrutura",
  group: "layout",
  avoid:
    "Para pessoas, use UserAvatar. Preserve proporção e contraste da marca nos dois temas.",
  order: 190,
  components: [
    "PageHeader",
    "AppVersion",
    "BrandMark",
    "NavCount",
    "ShellFrame",
    "CornerStack",
    "BulkProgress",
  ],
  description: "Cabeçalho, marca e versão do painel.",
  rule: "ShellFrame organiza a navegação. Use NavCount para exibir um ponto verde no canto superior direito de Conversas e Ações da IA quando houver pendências. Mantenha o total completo no nome acessível. Use CornerStack para o progresso de tarefas em segundo plano. BulkProgress depende da sessão e dos eventos ao vivo.",
  Preview: Identity,
} satisfies CatalogEntry;
