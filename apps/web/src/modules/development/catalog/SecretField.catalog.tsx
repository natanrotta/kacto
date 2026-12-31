import { useState } from "react";
import { Flex, SimpleGrid, Stack } from "@chakra-ui/react";
import { CopyField } from "@/design-system/forms/CopyField";
import { SecretField } from "@/design-system/forms/SecretField";
import { NumberField } from "@/design-system/forms/NumberField";
import { PhoneInput } from "@/design-system/forms/PhoneInput";
import { ScheduleFields } from "@/design-system/forms/ScheduleFields";
import { defaultSchedule } from "@/shared/utils/date/scheduleInput";
import { StyleguideLabel } from "@/modules/development/catalog/StyleguideLabel";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

function FieldsAndValues() {
  const [secret, setSecret] = useState("whsec_9f2c41aa07d3");
  const [count, setCount] = useState(3);
  const [phone, setPhone] = useState({ country: "BR", number: "" });
  const [schedule, setSchedule] = useState(defaultSchedule);
  return (
    <SimpleGrid columns={{ base: 1, md: 2 }} gap={4}>
      <Stack gap={3}>
        <CopyField
          label="URL do webhook"
          value="https://api.kacto.example/webhooks/abc123"
          copyLabel="Copiar URL"
        />
        <Flex gap={2} align="center">
          <StyleguideLabel>Em uma linha:</StyleguideLabel>
          <CopyField
            size="sm"
            value="pgo_ab12cd34"
            displayValue="pgo_ab12…cd34"
            copyLabel="Copiar token"
          />
        </Flex>
      </Stack>
      <Stack gap={3}>
        <SecretField
          label="Segredo do webhook"
          value={secret}
          onChange={setSecret}
          helperText="Assina cada envio."
        />
        <NumberField
          label="Tentativas (passo numérico)"
          value={count}
          onChange={setCount}
          min={0}
          max={10}
        />
      </Stack>
      <Stack gap={3}>
        <StyleguideLabel>Telefone com o país</StyleguideLabel>
        <PhoneInput label="Telefone" {...phone} onChange={setPhone} />
      </Stack>
      <Stack gap={3}>
        <StyleguideLabel>Data e hora de um agendamento</StyleguideLabel>
        <ScheduleFields
          value={schedule}
          onChange={setSchedule}
          dataCy="styleguide-schedule"
        />
      </Stack>
      <Stack gap={3}>
        <StyleguideLabel>Com o erro no lugar da ajuda</StyleguideLabel>
        <ScheduleFields
          value={schedule}
          onChange={setSchedule}
          error="Agende para daqui a pelo menos 5 minutos."
          dataCy="styleguide-schedule-error"
        />
      </Stack>
    </SimpleGrid>
  );
}

const Secret = editable(
  SecretField,
  {
    label: "text",
    value: "text",
    helperText: "text",
    isReadOnly: false,
    disabled: false,
  },
  { bind: { value: "onChange" } },
);
function KeyExample({
  readOnly = false,
  disabled = false,
}: {
  readOnly?: boolean;
  disabled?: boolean;
}) {
  const [key, setKey] = useState("pgo_exemplo");
  return (
    <Secret
      label="Chave de teste"
      value={key}
      onChange={setKey}
      isReadOnly={readOnly}
      disabled={disabled}
    />
  );
}
const Copy = editable(CopyField, { label: "text", value: "text" });

const Schedule = editable(ScheduleFields, { error: "text" });
function ScheduleExample() {
  const [value, setValue] = useState(defaultSchedule);
  return (
    <Schedule
      dataCy="styleguide-schedule-example"
      value={value}
      onChange={setValue}
    />
  );
}

export default {
  preview: "block",
  avoid: "Nunca cole credenciais reais nos exemplos do catálogo.",
  example: sample("SecretField · props", () => <KeyExample />),
  variants: [
    sample("Agendamento", () => <ScheduleExample />),

    sample("Somente leitura", () => <KeyExample readOnly />),
    sample("Copiar valor", () => (
      <Copy label="Identificador" value="contato_123" />
    )),
  ],
  states: [sample("Desabilitado", () => <KeyExample disabled />)],
  id: "values",
  title: "Valores e agendamento",
  group: "formularios",
  components: [
    "SecretField",
    "CopyField",
    "PhoneInput",
    "ScheduleFields",
    "DateFieldInput",
    "HourFieldInput",
  ],
  description: "Cópia, segredos, telefone internacional e data com hora.",
  rule: "Oculte segredos. Ao agendar, use o calendário e o campo de hora com sugestões de 15 em 15 minutos. Permita digitar qualquer minuto e exiba o fuso horário.",
  order: 104,
  Preview: FieldsAndValues,
} satisfies CatalogEntry;
