import { useState } from "react";
import { Button, Stack, Text } from "@chakra-ui/react";
import {
  Presence,
  useReducedMotion,
  type PresenceProps,
} from "@/design-system/motion";
import { editable, sample, type CatalogEntry } from "./entry";

const Animated = editable(Presence, {
  open: true,
  effect: ["fade", "slide", "collapse"],
});
function Example({ effect = "fade" }: Pick<PresenceProps, "effect">) {
  const [open, toggle] = useState(true);
  const reduced = useReducedMotion();
  return (
    <Stack>
      <Button aria-expanded={open} onClick={() => toggle((v) => !v)}>
        {open ? "Ocultar" : "Mostrar"}
      </Button>
      <Animated open={open} effect={effect}>
        <Text>{reduced ? "Movimento reduzido" : effect}</Text>
      </Animated>
    </Stack>
  );
}
export default {
  id: "presence",
  title: "Entrada e saída",
  group: "movimento",
  order: 220,
  components: ["Presence"],
  description: "Exibe e recolhe uma região com foco mantido no acionador.",
  rule: "Use fade para conteúdo, slide para contexto espacial e collapse para grupos. A preferência por menos movimento tem efeito imediato.",
  avoid:
    "Evite animar itens reciclados, a digitação ou cada resposta do cache.",
  Preview: Example,
  example: sample("Fade", () => <Example />),
  variants: [
    sample("Slide", () => <Example effect="slide" />),
    sample("Collapse", () => <Example effect="collapse" />),
  ],
} satisfies CatalogEntry;
