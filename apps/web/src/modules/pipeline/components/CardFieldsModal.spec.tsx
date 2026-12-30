import { queryKeys } from "@/core/query/queryKeys";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FeatureContext } from "@/core/access/FeatureContext";
import { renderWithProviders } from "@/test/render";
import { CardFieldsModal } from "./CardFieldsModal";

const repositories = vi.hoisted(() => ({
  pipeline: { updatePipeline: vi.fn() },
  customFields: { listTemplates: vi.fn() },
}));
vi.mock("@/core/di/repositories", () => ({ repositories }));
const onClose = vi.fn();
const pipeline = { id: "p1", groupId: "g", name: "Eventos", position: 0 };
function render(cardFields?: string[]) {
  return renderWithProviders(
    <FeatureContext.Provider value={["PIPELINE"]}>
      <CardFieldsModal
        pipeline={{ ...pipeline, cardFields }}
        onClose={onClose}
        finalFocusEl={() => null}
      />
    </FeatureContext.Provider>,
  );
}
const save = () => screen.getByRole("button", { name: "Salvar" });
const checkbox = (name: string) => screen.getByRole("checkbox", { name });
const preview = () =>
  within(screen.getByRole("article", { name: "Marina Costa" }));
beforeEach(() => {
  vi.resetAllMocks();
  repositories.customFields.listTemplates.mockResolvedValue([]);
  repositories.pipeline.updatePipeline.mockResolvedValue(pipeline);
});
describe("CardFieldsModal", () => {
  it("previews the selected lines, resets and discards without writing", async () => {
    render([]);
    expect(preview().queryByText("VIP")).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Restaurar padrão" }),
    );
    expect(preview().getByText("VIP")).toBeInTheDocument();
    await userEvent.click(checkbox("Telefone"));
    expect(checkbox("E-mail ou telefone")).not.toBeChecked();
    expect(preview().queryByText("marina@example.com")).toBeNull();
    await userEvent.click(checkbox("E-mail"));
    expect(preview().getByText("marina@example.com")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Descartar" }),
    );
    expect(onClose).toHaveBeenCalledOnce();
    expect(repositories.pipeline.updatePipeline).not.toHaveBeenCalled();
  });
  it("locks a pending save and cancels only stale column reads for this board", async () => {
    let resolve!: () => void;
    const saved = new Promise<void>((done) => {
      resolve = done;
    });
    repositories.pipeline.updatePipeline.mockImplementation(async () => {
      await saved;
      return { ...pipeline, cardFields: ["age"] };
    });
    const { queryClient } = render([]);
    const startRead = (id: string) => {
      const aborted = vi.fn();
      void queryClient
        .fetchQuery({
          queryKey: queryKeys.pipeline.column(id, "stage", {}, "manual"),
          meta: { stageId: "stage" },
          queryFn: ({ signal }) =>
            new Promise<void>((done) => {
              signal.addEventListener("abort", () => {
                aborted();
                done();
              });
            }),
        })
        .catch(() => undefined);
      return aborted;
    };
    const own = startRead("p1"),
      other = startRead("p2");
    await userEvent.click(checkbox("Tempo na etapa"));
    await userEvent.click(save());
    await waitFor(() => expect(checkbox("Valor")).toBeDisabled());
    expect(onClose).not.toHaveBeenCalled();
    resolve();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(own).toHaveBeenCalledOnce();
    expect(other).not.toHaveBeenCalled();
    await queryClient.cancelQueries();
  });

  it("retains the draft across template and save errors and keeps contact answers out of a pipeline-only session", async () => {
    repositories.customFields.listTemplates
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue([
        {
          name: "Plano",
          fields: [{ id: "f", label: "Modelo", type: "TEXT", options: [] }],
        },
      ]);
    repositories.pipeline.updatePipeline.mockRejectedValueOnce(
      new Error("offline"),
    );
    render(["deal:f", "contact:f"]);
    await userEvent.click(checkbox("Valor"));
    expect(save()).toBeDisabled();
    await userEvent.click(
      await screen.findByRole("button", { name: "Tentar de novo" }),
    );
    expect(await screen.findByText("Negócio · Modelo")).toBeInTheDocument();
    expect(screen.queryByText("Contato · Modelo")).toBeNull();
    expect(screen.queryByText("Campos personalizados do contato")).toBeNull();
    await userEvent.click(save());
    await waitFor(() => expect(save()).toBeEnabled());
    expect(checkbox("Valor")).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(save());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(repositories.pipeline.updatePipeline).toHaveBeenCalledWith("p1", {
      cardFields: ["deal:f", "value"],
    });
  });
});
