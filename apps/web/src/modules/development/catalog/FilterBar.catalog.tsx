import { useState } from "react";
import { Box, Flex, Stack } from "@chakra-ui/react";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { DayRangeCalendar } from "@/design-system/navigation/DayRangeCalendar";
import { DayRangeFilterMenu } from "@/design-system/navigation/DayRangeFilterMenu";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import {
  FiCircleDot,
  FiMessageCircle,
} from "@/design-system/foundations/icons";
import { StyleguideLabel } from "@/modules/development/catalog/StyleguideLabel";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

/** The filters of a page header (`.srch` + `.fbtn`): a short search and a
 *  menu per facet, which names the choice in force. */
function HeaderFilters() {
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("all");
  const [status, setStatus] = useState("off");
  const [days, setDays] = useState<{ from: string | null; to: string | null }>({
    from: null,
    to: null,
  });
  return (
    <Stack gap={3}>
      <StyleguideLabel>Filtros do cabeçalho</StyleguideLabel>
      <Flex gap={2} wrap="wrap" align="center">
        <Flex w="240px">
          <FilterBar
            size="sm"
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar nome ou número"
            searchLabel="Buscar dispositivo"
          />
        </Flex>
        <FilterMenu
          label="Canal"
          icon={FiMessageCircle}
          value={channel}
          allValue="all"
          onChange={setChannel}
          options={[
            { value: "all", label: "Todos" },
            {
              value: "WHATSAPP",
              label: "WhatsApp",
              icon: <DeviceTypeIcon type="WHATSAPP" />,
            },
            {
              value: "INSTAGRAM",
              label: "Instagram",
              icon: <DeviceTypeIcon type="INSTAGRAM" />,
            },
          ]}
        />
        <FilterMenu
          label="Status"
          icon={FiCircleDot}
          value={status}
          allValue="all"
          onChange={setStatus}
          options={[
            { value: "all", label: "Todos" },
            { value: "on", tone: "success", label: "Conectados" },
            { value: "off", tone: "error", label: "Desconectados" },
          ]}
        />
        <DayRangeFilterMenu
          label="Agendado para"
          allowFuture
          singleDayOnStart
          from={days.from}
          to={days.to}
          onChange={(from, to) =>
            setDays({ from: from || null, to: to || null })
          }
          onClear={() => setDays({ from: null, to: null })}
          dataCy="styleguide-day-range"
        />
      </Flex>
      <StyleguideLabel>Período (dentro de um menu de filtro)</StyleguideLabel>
      <Box
        w="280px"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="lg"
        pt="2"
      >
        <DayRangeCalendar
          from={days.from}
          to={days.to}
          onChange={(from, to) =>
            setDays({ from: from || null, to: to || null })
          }
          ariaLabel="Período"
        />
      </Box>
    </Stack>
  );
}

const Search = editable(
  FilterBar,
  { searchPlaceholder: "text", searchValue: "text", size: ["sm", "md"] },
  { bind: { searchValue: "onSearchChange" } },
);
function SearchExample({ compact = false }: { compact?: boolean }) {
  const [query, setQuery] = useState("");
  return (
    <Search
      size={compact ? "sm" : "md"}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="Buscar contatos"
    />
  );
}
const Status = editable(FilterMenu<string>, {
  label: "text",
  options: { items: { label: "text" } },
});
function FilterExample() {
  const [value, setValue] = useState("all");
  return (
    <Status
      label="Status"
      icon={FiCircleDot}
      value={value}
      allValue="all"
      onChange={setValue}
      options={[
        { value: "all", label: "Todos" },
        { value: "on", tone: "success", label: "Conectados" },
        { value: "off", tone: "error", label: "Desconectados" },
      ]}
    />
  );
}

const Calendar = editable(DayRangeCalendar, { ariaLabel: "text" });
const PeriodMenu = editable(DayRangeFilterMenu, {
  label: "text",
  portalled: true,
});
function PeriodExample({ menu = false }: { menu?: boolean }) {
  const [range, setRange] = useState<{
    from: string | null;
    to: string | null;
  }>({ from: null, to: null });
  const onChange = (from: string | null, to: string | null) =>
    setRange({ from: from || null, to: to || null });
  return menu ? (
    <PeriodMenu
      label="Enviado em"
      {...range}
      onChange={onChange}
      onClear={() => setRange({ from: null, to: null })}
    />
  ) : (
    <Box maxW="280px">
      <Calendar ariaLabel="Período" {...range} onChange={onChange} />
    </Box>
  );
}

export default {
  preview: "block",
  example: sample("FilterBar · props", () => <SearchExample />),
  variants: [
    sample("Calendário", () => <PeriodExample />),
    sample("Filtro por período", () => <PeriodExample menu />),

    sample("Compacto", () => <SearchExample compact />),
    sample("Filtro por status", () => <FilterExample />),
  ],
  id: "filters",
  title: "Busca e filtros",
  group: "navegacao",
  components: [
    "FilterBar",
    "FilterMenu",
    "StatusDot",
    "DayRangeCalendar",
    "DayRangeFilterMenu",
  ],
  description:
    "Busca pelo nome e filtros por canal, estado ou intervalo de dias.",
  rule: "Para agendamentos, habilite datas futuras e seleção de um dia ou intervalo. Em diálogos, use portalled={false} no filtro de período. Use a versão compacta no cabeçalho. Dê um nome acessível à busca. Use tone para exibir o indicador de status e deixe a opção Todos sem indicador. Omita allValue quando o filtro exigir uma escolha, como o tipo de item na Lixeira.",
  avoid:
    "Para um campo que grava dados, use FormField. Mantenha o filtro reversível e preserve a busca ao recuperar uma falha.",
  order: 105,
  Preview: HeaderFilters,
} satisfies CatalogEntry;
