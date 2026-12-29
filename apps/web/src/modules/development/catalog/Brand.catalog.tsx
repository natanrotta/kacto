import type { CatalogEntry } from "./entry";
import { Flex, Stack, Text } from "@chakra-ui/react";
import { BrandLogo, BrandMark } from "@/design-system/media/BrandMark";
import { MarketplaceTile } from "@/design-system/media/MarketplaceTile";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { DEVICE_TYPES } from "@kacto/shared-types";

function BrandDoc() {
  return (
    <Stack gap={6}>
      <Flex align="center" wrap="wrap" gap={8}>
        <Stack align="center">
          <BrandLogo />
          <Text textStyle="caption">Completa</Text>
        </Stack>
        <Stack align="center">
          <BrandLogo variant="crm" width="189px" />
          <Text textStyle="caption">Completa com CRM</Text>
        </Stack>
        <Stack align="center">
          <BrandMark size={46} />
          <Text textStyle="caption">Cacto</Text>
        </Stack>
        <Stack align="center">
          <MarketplaceTile />
          <Text textStyle="caption">Marketplace</Text>
        </Stack>
      </Flex>
      <Text textStyle="label">Canais</Text>
      <Flex gap={6} wrap="wrap">
        {DEVICE_TYPES.map((type) => (
          <DeviceTypeIcon key={type} type={type} showLabel />
        ))}
      </Flex>
    </Stack>
  );
}

export default {
  id: "brand",
  title: "Marca e canais",
  group: "fundamentos",
  components: ["Marca", "BrandLogo", "MarketplaceTile"],
  description: "Ícones da Kacto CRM, do Marketplace e dos canais.",
  rule: "Mantenha a proporção do símbolo e identifique cada canal pelo nome.",
  avoid: "Evite depender apenas da cor da marca para distinguir canais.",
  order: 250,
  Preview: BrandDoc,
} satisfies CatalogEntry;
