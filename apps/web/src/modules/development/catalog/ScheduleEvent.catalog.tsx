import { useState } from "react";
import { Flex, Text } from "@chakra-ui/react";
import { FeatureContext } from "@/core/access/FeatureContext";
import { CalendarContext } from "@/shared/context/calendar";
import { ScheduleEvent } from "@/entities/calendar/ScheduleEvent";
import { editable, sample, type CatalogEntry } from "./entry";

const Shortcut = editable(ScheduleEvent, { contactId: "text" });
function Example() {
  const [selected, select] = useState(false);
  return (
    <FeatureContext.Provider value={["CONTACTS", "CALENDAR"]}>
      <CalendarContext.Provider value={() => select(true)}>
        <Flex align="center" gap="2">
          <Shortcut contactId="contact" />
          <Text fontSize="sm" role="status">
            {selected
              ? "Contato selecionado para o evento"
              : "Agendar com o contato"}
          </Text>
        </Flex>
      </CalendarContext.Provider>
    </FeatureContext.Provider>
  );
}
export default {
  id: "schedule-event",
  title: "Agendar evento",
  group: "dados",
  components: ["ScheduleEvent"],
  description: "Atalho para a agenda com o contato preenchido.",
  rule: "Use no contato salvo, no negócio e na conversa individual. O contexto da sessão controla a disponibilidade.",
  avoid: "Evite em grupos ou antes de salvar o contato.",
  order: 260,
  example: sample("Agendar com o contato", () => <Example />),
  variants: [],
  Preview: Example,
} satisfies CatalogEntry;
