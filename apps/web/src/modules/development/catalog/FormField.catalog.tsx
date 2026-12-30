import { useState } from "react";
import type { AccountEventType } from "@kacto/shared-types";
import { SimpleGrid, Stack } from "@chakra-ui/react";
import { CheckboxField } from "@/design-system/forms/CheckboxField";
import { Switch } from "@/design-system/primitives/switch";
import { EventTypesField } from "@/entities/events/EventTypesField";
import { FormField } from "@/design-system/forms/FormField";
import { PasswordField } from "@/design-system/forms/PasswordField";
import { PasswordStrengthIndicator } from "@/modules/auth";
import { ScopeField } from "@/entities/events/ScopeField";
import { SelectControl, SelectField } from "@/design-system/forms/SelectField";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { NumberField } from "@/design-system/forms/NumberField";
import { TextAreaField } from "@/design-system/forms/TextAreaField";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

function FieldSection() {
  const [isChecked, setIsChecked] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);
  const [heard, setHeard] = useState<AccountEventType[]>(["deal.won"]);
  const [name, setName] = useState("Dispositivo principal");
  const [password, setPassword] = useState("Abc123!x");
  const [kind, setKind] = useState("text");
  const [count, setCount] = useState(3);
  const [notes, setNotes] = useState("");

  return (
    <>
      <SimpleGrid columns={{ base: 1, md: 2 }} gap={4}>
        <FormField label="Padrão" value={name} onChange={setName} />
        <FormField
          label="Com ajuda"
          value=""
          onChange={() => {}}
          placeholder="https://"
          helperText="Texto de apoio abaixo do campo."
        />
        <FormField
          label="Com erro"
          value="abc"
          onChange={() => {}}
          error="Formato inválido."
        />
        <FormField
          label="Desabilitado"
          value="somente leitura"
          onChange={() => {}}
          disabled
        />
        <Stack gap={2}>
          <PasswordField
            label="Senha"
            value={password}
            onChange={setPassword}
          />
          <PasswordStrengthIndicator password={password} />
        </Stack>
        <SelectField
          label="Seleção"
          value={kind}
          onChange={setKind}
          options={[
            { value: "text", label: "Texto" },
            { value: "image", label: "Imagem" },
          ]}
        />
        <NumberField label="Número" value={count} onChange={setCount} />
        <TextAreaField
          label="Texto longo"
          value={notes}
          onChange={setNotes}
          placeholder="Escreva algo…"
          helperText="Até 4096 caracteres."
        />
        <CheckboxField
          label="Opção"
          description="Uma linha que explica a opção."
          checked={isChecked}
          onChange={setIsChecked}
        />
        <Switch
          colorPalette="gray"
          checked={isChecked}
          onCheckedChange={({ checked }) => setIsChecked(checked)}
        >
          Interruptor
        </Switch>
        <SwitchRow
          isFlush
          label="Linha com interruptor"
          hint="Uma linha que explica o que ela liga."
          checked={isChecked}
          onChange={setIsChecked}
        />
        <ScopeField
          label="Tudo ou uma escolha"
          allLabel="Tudo"
          selectedLabel="Só o escolhido"
          scope={isChecked ? "selected" : "all"}
          onScopeChange={(scope) => setIsChecked(scope === "selected")}
          options={[
            { id: "a", label: "Primeira" },
            { id: "b", label: "Segunda" },
          ]}
          isError={false}
          loadError="Não foi possível carregar."
          deletedNotice="Uma escolha foi apagada."
          value={chosen}
          onChange={setChosen}
        />
        <EventTypesField
          options={["deal.won", "deal.lost", "chat.started"]}
          value={heard}
          onChange={setHeard}
        />
      </SimpleGrid>
    </>
  );
}

const Field = editable(
  FormField,
  {
    label: "text",
    value: "text",
    placeholder: "text",
    helperText: "text",
    error: "text",
    size: ["xs", "sm", "md", "lg"],
    required: false,
    disabled: false,
  },
  { bind: { value: "onChange" } },
);
const addressLabels = {
  "pt-BR":
    "Endereço de e-mail da pessoa responsável por acompanhar a solicitação",
  en: "Email address of the person responsible for following up on the request",
  es: "Correo electrónico de la persona responsable del seguimiento de la solicitud",
};
function InputExample({
  language,
  error,
  disabled,
  required,
}: {
  language?: keyof typeof addressLabels;
  error?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const [text, setText] = useState("");
  return (
    <Field
      label={language ? addressLabels[language] : "Nome"}
      value={text}
      onChange={setText}
      placeholder={language ? "contato@example.org" : "Nome do contato"}
      size="sm"
      error={error}
      disabled={disabled}
      required={required}
    />
  );
}
const Check = editable(
  CheckboxField,
  { label: "text", checked: false },
  { bind: { checked: "onChange" } },
);
function CheckExample() {
  const [checked, setChecked] = useState(false);
  return (
    <Check label="Receber avisos" checked={checked} onChange={setChecked} />
  );
}
const Area = editable(
  TextAreaField,
  {
    label: "text",
    value: "text",
    placeholder: "text",
    rows: { min: 1, max: 10 },
    isFill: false,
    disabled: false,
  },
  { bind: { value: "onChange" } },
);
function AreaExample() {
  const [text, setText] = useState("");
  return <Area label="Observações" rows={3} value={text} onChange={setText} />;
}

function Toggle({
  checked,
  onChange,
  children,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: string;
  disabled: boolean;
}) {
  return (
    <Switch
      checked={checked}
      onCheckedChange={({ checked }) => onChange(checked)}
      disabled={disabled}
    >
      {children}
    </Switch>
  );
}

const Preference = editable(
  Toggle,
  { checked: false, disabled: false, children: "text" },
  { bind: { checked: "onChange" } },
);

function SwitchExample({ disabled = false }: { disabled?: boolean }) {
  const [checked, setChecked] = useState(true);
  return (
    <Preference checked={checked} onChange={setChecked} disabled={disabled}>
      Notificações
    </Preference>
  );
}

const Numeric = editable(
  NumberField,
  { label: "text", value: { min: 0, max: 10 }, error: "text", disabled: false },
  { bind: { value: "onChange" } },
);
function QuantityExample() {
  const [count, setCount] = useState(3);
  return <Numeric label="Quantidade" value={count} onChange={setCount} />;
}

const Password = editable(
  PasswordField,
  {
    label: "text",
    value: "text",
    error: "text",
    helperText: "text",
    placeholder: "text",
  },
  { bind: { value: "onChange" } },
);
function PasswordExample() {
  const [password, setPassword] = useState("Abc123!x");
  return (
    <Stack>
      <Password
        label="Senha de exemplo"
        value={password}
        onChange={setPassword}
      />
      <PasswordStrengthIndicator password={password} />
    </Stack>
  );
}

const Select = editable(
  SelectField,
  {
    label: "text",
    value: ["text", "image"],
    error: "text",
    isDisabled: false,
    options: { items: { label: "text" } },
  },
  { bind: { value: "onChange" } },
);
function SelectExample() {
  const [kind, setKind] = useState("text");
  return (
    <Select
      searchable
      label="Tipo de mensagem"
      value={kind}
      onChange={setKind}
      options={[
        { value: "text", label: "Texto" },
        { value: "image", label: "Imagem" },
      ]}
    />
  );
}

const MultipleSelect = editable(SelectControl, {
  label: "text",
  placeholder: "text",
  clearable: true,
  isDisabled: false,
  options: { items: { label: "text" } },
});
function MultipleSelectExample() {
  const [selected, setSelected] = useState(["text"]);
  return (
    <MultipleSelect
      label="Tipos de mensagem"
      selected={selected}
      onChange={setSelected}
      multiple
      clearable
      placeholder="Escolha os tipos"
      options={[
        { value: "text", label: "Texto" },
        { value: "image", label: "Imagem" },
      ]}
    />
  );
}

export default {
  preview: "block",
  avoid: "Não use apenas o placeholder para identificar o campo.",
  example: sample("FormField · props", () => <InputExample />),
  variants: [
    sample("Número", () => <QuantityExample />),
    sample("Senha e indicador de força", () => <PasswordExample />),
    sample("Seleção", () => <SelectExample />),
    sample("Seleção múltipla", () => <MultipleSelectExample />),
    sample("Switch · interruptor", () => <SwitchExample />),
    sample("Rótulo longo · pt-BR", () => <InputExample language="pt-BR" />),
    sample("Rótulo longo · en", () => <InputExample language="en" />),
    sample("Rótulo longo · es", () => <InputExample language="es" />),
    sample("Obrigatório", () => <InputExample required />),
    sample("Texto longo", () => <AreaExample />),
    sample("Caixa de seleção", () => <CheckExample />),
  ],
  states: [
    sample("Erro de validação", () => <InputExample error="Informe o nome." />),
    sample("Desabilitado", () => <InputExample disabled />),
  ],
  id: "fields",
  title: "Campos",
  group: "formularios",
  components: [
    "FormField",
    "PasswordField",
    "PasswordStrengthIndicator",
    "SelectField",
    "SelectControl",
    "OptionSearch",
    "NumberField",
    "TextAreaField",
    "CheckboxField",
    "ScopeField",
    "EventTypesField",
    "OptionGroupHeader",
  ],
  description: "Entradas de texto, senha, número e seleção.",
  rule: "Associe o erro ao campo. Quando houver erro, mostre a orientação de correção no lugar da ajuda.",
  order: 50,
  Preview: FieldSection,
} satisfies CatalogEntry;
