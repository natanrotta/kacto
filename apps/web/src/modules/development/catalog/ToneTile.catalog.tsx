import { Flex } from "@chakra-ui/react";
import { DEVICE_TYPES } from "@pingo/shared-types";
import { FiGrid, FiInbox, FiSend } from "@/design-system/foundations/icons";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { ToneTile } from "@/design-system/layout/ToneTile";
import { PageIconTile } from "@/design-system/layout/PageIconTile";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

const STATUSES = ["success", "info", "warning", "error", "neutral"] as const;

function BadgeSection() {
  return (
    <>
      <Flex gap={2} wrap="wrap">
        {STATUSES.map((status) => (
          <StatusBadge key={status} status={status} label={status} />
        ))}
      </Flex>
      <Flex gap={4} wrap="wrap" align="center" mt={4}>
        {DEVICE_TYPES.map((type) => (
          <DeviceTypeIcon key={type} type={type} showLabel />
        ))}
        {DEVICE_TYPES.map((type) => (
          <DeviceTypeIcon key={type} type={type} boxSize={8} />
        ))}
      </Flex>
      <Flex gap={2} wrap="wrap" align="center" mt={4}>
        {STATUSES.map((tone) => (
          <ToneTile key={tone} icon={FiGrid} tone={tone} />
        ))}
      </Flex>
      <Flex gap={2} wrap="wrap" align="center" mt={4}>
        <PageIconTile icon={FiGrid} />
      </Flex>
    </>
  );
}

const Tile = editable(ToneTile, { tone: STATUSES });
const Channel = editable(DeviceTypeIcon, {
  type: DEVICE_TYPES,
  showLabel: false,
  boxSize: { min: 3, max: 12 },
});

const symbols = { inbox: FiInbox, grid: FiGrid, send: FiSend };
function PageSymbol({ symbol }: { symbol: keyof typeof symbols }) {
  return <PageIconTile icon={symbols[symbol]} />;
}
const PageIcon = editable(
  PageSymbol,
  { symbol: Object.keys(symbols) },
  { scenario: true },
);

export default {
  example: sample("ToneTile · props", () => <Tile icon={FiGrid} tone="info" />),
  variants: [
    sample("Ícone da página", () => <PageIcon symbol="grid" />),

    sample("Canal", () => <Channel type="WHATSAPP" showLabel />),
    sample("Sucesso", () => <Tile icon={FiGrid} tone="success" />),
  ],
  states: [
    sample("Atenção", () => <Tile icon={FiGrid} tone="warning" />),
    sample("Erro", () => <Tile icon={FiGrid} tone="error" />),
  ],
  id: "badges",
  title: "Ícones de status",
  group: "dados",
  components: ["ToneTile", "DeviceTypeIcon", "PageIconTile"],
  description: "Ícones para canais, estados e títulos de página.",
  rule: "Combine a cor com um texto que identifique o estado.",
  avoid:
    "Prefira StatusBadge para um estado compacto. Um ícone colorido sozinho pode ser ambíguo.",
  order: 40,
  Preview: BadgeSection,
} satisfies CatalogEntry;
