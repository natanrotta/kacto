import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import {
  Box,
  Button,
  Flex,
  SimpleGrid,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import { SelectionBar } from "@/design-system/actions/SelectionBar";
import { FiRotateCcw } from "@/design-system/foundations/icons";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { AppDrawer } from "@/design-system/overlays/AppDrawer";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { Panel } from "@/design-system/layout/Panel";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { rowMenuPlacement } from "@/design-system/overlays/menuPlacement";
import { StyleguideLabel } from "@/modules/development/catalog/StyleguideLabel";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";

interface DemoDevice {
  id: string;
  name: string;
  type: "WHATSAPP" | "WHATSAPP_OFFICIAL" | "INSTAGRAM";
  status: "success" | "warning" | "error";
  statusLabel: string;
  sent: number;
}

const DEVICES: DemoDevice[] = [
  {
    id: "1",
    name: "Atendimento",
    type: "WHATSAPP_OFFICIAL",
    status: "success",
    statusLabel: "Conectado",
    sent: 1284,
  },
  {
    id: "2",
    name: "Vendas",
    type: "WHATSAPP",
    status: "warning",
    statusLabel: "Reconectar",
    sent: 312,
  },
  {
    id: "3",
    name: "@cuidda",
    type: "INSTAGRAM",
    status: "error",
    statusLabel: "Desconectado",
    sent: 0,
  },
];

const COLUMNS: DataTableColumn<DemoDevice>[] = [
  {
    key: "name",
    header: "Dispositivo",
    width: "minmax(0, 2fr)",
    render: (row) => (
      <Flex align="center" gap={2.5} minW={0}>
        <DeviceTypeIcon type={row.type} />
        <Text truncate fontWeight="500">
          {row.name}
        </Text>
      </Flex>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <StatusBadge status={row.status} label={row.statusLabel} />
    ),
  },
  {
    key: "sent",
    header: "Enviadas",
    align: "end",
    width: "100px",
    render: (row) => (
      <Text textStyle="numeric">{row.sent.toLocaleString("pt-BR")}</Text>
    ),
  },
];

const GROUPS = [
  {
    key: "WHATSAPP",
    label: "WhatsApp",
    icon: <DeviceTypeIcon type="WHATSAPP" boxSize={3.5} />,
    rows: [...DEVICES, ...DEVICES].map((device, index) => ({
      ...device,
      id: `wa-${index}`,
    })),
  },
  {
    key: "INSTAGRAM",
    label: "Instagram",
    icon: <DeviceTypeIcon type="INSTAGRAM" boxSize={3.5} />,
    rows: DEVICES.slice(2),
  },
];

const MORE_DEVICES = Array.from({ length: 150 }, (_, index) => {
  const sample = DEVICES[index % DEVICES.length]!;
  return {
    ...sample,
    id: String(index + 4),
    name: sample.name + " " + (index + 4),
  };
});

const RECOVERED_DEVICES = [...DEVICES, ...MORE_DEVICES];

function Tables() {
  const { t } = useTranslation("common");
  const [recovered, setRecovered] = useState(false);
  const drawer = useDisclosure();
  const [selected, setSelected] = useState<string | null>("1");

  return (
    <>
      <Stack gap={3}>
        <StyleguideLabel>
          Painel com tabela (cabeçalho fixo) e esqueleto
        </StyleguideLabel>
        <SimpleGrid columns={{ base: 1, lg: 2 }} gap={4}>
          <Panel
            title="Dispositivos"
            description="Os números e contas conectados."
            actions={
              <Button size="xs" variant="outline" onClick={drawer.onOpen}>
                Abrir gaveta
              </Button>
            }
          >
            <DataTable
              ariaLabel="Dispositivos"
              columns={COLUMNS}
              rows={recovered ? RECOVERED_DEVICES : DEVICES}
              getRowId={(row) => row.id}
              selectedId={selected}
              onRowClick={(row) => setSelected(row.id)}
              footer={
                recovered ? undefined : (
                  <Box textAlign="center" py="2">
                    <Text role="status" fontSize="xs" color="text.muted">
                      {t("errors.loadError")}
                    </Text>
                    <LoadMoreFooter
                      failed
                      isLoading={false}
                      onLoadMore={() => setRecovered(true)}
                    />
                  </Box>
                )
              }
            />
          </Panel>
          <Panel title="Carregando">
            <TableSkeleton rows={3} />
          </Panel>
        </SimpleGrid>
        <Panel title="Por tipo, com menu por linha">
          <DataTable
            ariaLabel="Dispositivos por tipo"
            columns={COLUMNS}
            rows={DEVICES}
            getRowId={(row) => row.id}
            rowHeight="64px"
            groups={GROUPS}
            renderRowActions={(row) => {
              const run = GROUPS.find((group) => group.rows.includes(row));
              const rows = run?.rows ?? [];
              return (
                <ActionMenu
                  triggerLabel={`Ações de ${row.name}`}
                  // The last two rows of a run open upward.
                  placement={rowMenuPlacement(rows.indexOf(row), rows.length)}
                  items={[
                    { label: "Editar", onClick: () => undefined },
                    {
                      label: "Excluir",
                      onClick: () => undefined,
                      isDanger: true,
                    },
                  ]}
                />
              );
            }}
          />
        </Panel>
        <Panel title="Vazio">
          <DataTable
            ariaLabel="Sem itens"
            columns={COLUMNS}
            rows={[]}
            getRowId={(row) => row.id}
            empty={
              <EmptyState
                title="Nenhum dispositivo"
                description="Conecte o primeiro número."
                size="sm"
              />
            }
          />
        </Panel>
      </Stack>
      <AppDrawer
        isOpen={drawer.open}
        onClose={drawer.onClose}
        title="Detalhes"
        footer={
          <Button size="sm" variant="outline" onClick={drawer.onClose}>
            Fechar
          </Button>
        }
      >
        <Text color="text.secondary">
          Uma gaveta à direita, com fundo escurecido e foco preso.
        </Text>
      </AppDrawer>
    </>
  );
}

function DeviceTable({
  rows,
  grouped = false,
  volume = false,
}: {
  rows: number;
  grouped?: boolean;
  volume?: boolean;
}) {
  const devices = RECOVERED_DEVICES.slice(0, rows);
  const groups = grouped
    ? GROUPS.map((group) => ({
        ...group,
        rows: devices.filter((device) => device.type.startsWith(group.key)),
      })).filter((group) => group.rows.length)
    : undefined;
  return (
    <Box h="16rem">
      <DataTable
        columns={COLUMNS}
        rows={devices}
        getRowId={(row) => row.id}
        ariaLabel="Dispositivos"
        groups={groups}
        virtualize={volume}
        empty={
          <EmptyState
            title="Nenhum dispositivo"
            description="Adicione um número para começar."
            size="sm"
          />
        }
      />
    </Box>
  );
}
const TableExample = editable(
  DeviceTable,
  {
    rows: { min: 0, max: RECOVERED_DEVICES.length },
    grouped: false,
    volume: false,
  },
  { scenario: true },
);

const Rows = editable(TableSkeleton, {
  phase: ["pending", "skeleton"],
  rows: { min: 1, max: 12 },
  columns: { min: 1, max: 6 },
  hasAvatar: true,
});
const Surface = editable(Panel, {
  title: "text",
  description: "text",
  children: "text",
});
const Drawer = editable(AppDrawer, {
  title: "text",
  children: "text",
  size: ["xs", "sm", "md", "lg"],
});
function DrawerExample() {
  const drawer = useDisclosure();
  return (
    <>
      <Button onClick={drawer.onOpen}>Abrir painel</Button>
      <Drawer
        isOpen={drawer.open}
        onClose={drawer.onClose}
        title="Contato"
        size="md"
      >
        Ana Souza
      </Drawer>
    </>
  );
}

function SelectionExample({
  count,
  label,
  isBusy,
}: {
  count: number;
  label: string;
  isBusy: boolean;
}) {
  const [active, setActive] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setActive(!active)}>
        {active ? "Fechar exemplo" : "Selecionar itens"}
      </Button>
      {active && (
        <SelectionBar
          count={count}
          label={label}
          isBusy={isBusy}
          onClear={() => setActive(false)}
        >
          <Button
            size="sm"
            variant="ghost"
            disabled={isBusy}
            aria-label="Restaurar"
            onClick={() => setActive(false)}
          >
            <FiRotateCcw />
            <span data-caption="">Restaurar</span>
          </Button>
        </SelectionBar>
      )}
    </>
  );
}

const Selection = editable(
  SelectionExample,
  {
    count: { min: 1, max: 100 },
    label: "text",
    isBusy: true,
  },
  { scenario: true },
);

export default {
  preview: "block",
  example: sample("DataTable · props", () => (
    <TableExample rows={DEVICES.length} />
  )),
  variants: [
    sample("Ações da seleção", () => (
      <Selection count={2} label="Ações da seleção" isBusy={false} />
    )),
    sample("Painel", () => (
      <Surface title="Contatos" description="Importação concluída">
        12 contatos
      </Surface>
    )),
    sample("Carregando tabela", () => <Rows rows={3} columns={2} hasAvatar />),
    sample("Painel lateral", () => <DrawerExample />),

    sample("Agrupada", () => <TableExample grouped rows={DEVICES.length} />),
    sample("Lista virtual", () => (
      <TableExample volume rows={RECOVERED_DEVICES.length} />
    )),
  ],
  states: [sample("Sem dados", () => <TableExample rows={0} />)],
  id: "table",
  title: "Tabelas e painéis",
  group: "dados",
  components: [
    "DataTable",
    "Panel",
    "TableSkeleton",
    "AppDrawer",
    "SelectionBar",
  ],
  description:
    "Linhas selecionáveis e agrupadas, ações, paginação e gaveta de detalhes.",
  rule: "Use uma chave estável por linha e preserve os resultados enquanto filtra. Agrupe as ações na SelectionBar verde com nomes acessíveis mesmo quando só o ícone estiver visível. Use data-destructive e uma superfície contrastante para a ação de excluir. Mantenha o menu de ações sempre visível e preserve a tabela se só a próxima página falhar.",
  avoid:
    "Em listas que não exigem comparação, use uma lista semântica simples. Em telas pequenas, priorize as colunas essenciais.",
  order: 109,
  Preview: Tables,
} satisfies CatalogEntry;
