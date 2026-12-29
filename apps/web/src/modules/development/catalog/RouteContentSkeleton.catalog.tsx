import { useState } from "react";
import { Stack } from "@chakra-ui/react";
import {
  editable,
  sample,
  type CatalogEntry,
} from "@/modules/development/catalog/entry";
import { DetailPageGuard } from "@/design-system/feedback/DetailPageGuard";
import { GlobalErrorBoundary } from "@/app/GlobalErrorBoundary";
import { RouteErrorBoundary } from "@/app/router/RouteErrorBoundary";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { RouteContentSkeleton } from "@/app/router/RouteContentSkeleton";

function Loading() {
  const [state, setState] = useState("loading");
  return (
    <GlobalErrorBoundary>
      <RouteErrorBoundary>
        <Stack gap="4">
          <SegmentedControl
            ariaLabel="Estado da página"
            value={state}
            onChange={setState}
            options={[
              { value: "loading", label: "Rota" },
              { value: "detail", label: "Detalhe" },
              { value: "missing", label: "Ausente" },
              { value: "error", label: "Erro" },
            ]}
          />
          {state === "loading" ? (
            <RouteContentSkeleton />
          ) : (
            <DetailPageGuard
              isLoading={state === "detail"}
              error={state === "error"}
              entity={null}
            >
              {null}
            </DetailPageGuard>
          )}
        </Stack>
      </RouteErrorBoundary>
    </GlobalErrorBoundary>
  );
}

function RouteState({
  state,
  skeletonVariant,
}: {
  state: string;
  skeletonVariant?: "single" | "two-column" | "profile";
}) {
  return state === "loading" ? (
    <RouteContentSkeleton />
  ) : (
    <DetailPageGuard
      skeletonVariant={skeletonVariant}
      isLoading={state === "detail"}
      error={state === "error"}
      entity={null}
    >
      {null}
    </DetailPageGuard>
  );
}
const PageExample = editable(
  RouteState,
  {
    state: ["loading", "detail", "missing", "error"],
    skeletonVariant: ["single", "two-column", "profile"],
  },
  { scenario: true },
);

export default {
  preview: "block",
  example: sample("Carregamento da rota", () => (
    <PageExample state="loading" />
  )),
  variants: [
    sample("Detalhe", () => (
      <PageExample state="detail" skeletonVariant="profile" />
    )),
  ],
  states: [
    sample("Ausente", () => <PageExample state="missing" />),
    sample("Falha", () => <PageExample state="error" />),
  ],
  id: "skeletons",
  title: "Estados da página",
  group: "feedback",
  avoid:
    "Durante uma atualização parcial, mantenha o conteúdo disponível e sinalize atividade localmente.",
  order: 180,
  components: [
    "DelayedSkeleton",
    "DetailPageSkeleton",
    "RouteContentSkeleton",
    "DetailPageGuard",
    "GlobalErrorBoundary",
    "RouteErrorBoundary",
  ],
  description:
    "Transição entre carregamento de rota, detalhe, ausência e falha.",
  rule: "Use o esqueleto correspondente à página. Reserve os limites de erro para falhas de renderização.",
  Preview: Loading,
} satisfies CatalogEntry;
