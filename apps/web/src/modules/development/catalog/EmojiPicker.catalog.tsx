import { EmojiGrid } from "@/design-system/media/EmojiGrid";
import { EmojiPickerDialog } from "@/design-system/media/EmojiPickerDialog";
import { useState } from "react";
import { Button, Flex, Stack, Text } from "@chakra-ui/react";
import { EmojiPicker } from "@/design-system/media/EmojiPicker";
import { StyleguideLabel } from "@/modules/development/catalog/StyleguideLabel";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

/** The emoji button of a composer: a grid of common emojis, by keyboard
 *  too; and how it looks disabled. */
function EmojiPickers() {
  const [picked, setPicked] = useState("");
  return (
    <Stack gap={3}>
      <StyleguideLabel>Seletor de emoji</StyleguideLabel>
      <Flex gap={3} align="center">
        <EmojiPicker
          label="Emoji"
          onSelect={(emoji) => setPicked(picked + emoji)}
        />
        <EmojiPicker
          label="Emoji (desativado)"
          onSelect={() => undefined}
          isDisabled
        />
        <Text fontSize="sm" color="text.secondary" minH="5">
          {picked}
        </Text>
      </Flex>
    </Stack>
  );
}

const Picker = editable(EmojiPicker, { label: "text", isDisabled: false });
function EmojiExample({
  disabled = false,
  initial = "",
}: {
  disabled?: boolean;
  initial?: string;
}) {
  const [picked, set] = useState(initial);
  return (
    <Flex gap="2" align="center">
      <Picker
        label="Emoji"
        isDisabled={disabled}
        onSelect={(emoji) => set(picked + emoji)}
      />
      <Text>{picked}</Text>
    </Flex>
  );
}

function AllEmojis({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const [emoji, setEmoji] = useState("🚀");
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {emoji} Mais emojis
      </Button>
      {open && (
        <EmojiPickerDialog
          title={title}
          onClose={() => setOpen(false)}
          onSelect={setEmoji}
        />
      )}
    </>
  );
}

const EditableGrid = editable(EmojiGrid, { label: "text", moreLabel: "text" });
function GridExample() {
  const [value, set] = useState("🚀");
  return (
    <EditableGrid
      label="Emoji"
      moreLabel="Mais emojis"
      value={value}
      onChange={set}
    />
  );
}
const DialogExample = editable(AllEmojis, { title: "text" });

export default {
  example: sample("EmojiPicker · props", () => <EmojiExample />),
  variants: [
    sample("Seleção no formulário", () => <GridExample />),
    sample("Com mensagem", () => <EmojiExample initial="Olá!" />),
    sample("Seletor completo", () => <DialogExample title="Escolher emoji" />),
  ],
  states: [sample("Desabilitado", () => <EmojiExample disabled />)],
  id: "emoji",
  title: "Emojis",
  group: "midia",
  components: [
    "EmojiPicker",
    "EmojiPickerDialog",
    "EmojiPickerPanel",
    "EmojiGrid",
  ],
  description: "Escolha de emoji por teclado ou ponteiro.",
  rule: "Use a grade rápida na conversa. Em formulários de grupos e setores, use EmojiGrid com a busca em popover.",
  avoid:
    "Evite carregar o catálogo completo em repouso. Para opções fixas de reação, use os controles de reação da conversa.",
  order: 102,
  Preview: EmojiPickers,
} satisfies CatalogEntry;
