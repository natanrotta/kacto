import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { KnowledgePanel } from "./KnowledgePanel";

const knowledge = vi.hoisted(() => ({ list: vi.fn(), remove: vi.fn() }));
vi.mock("@/core/di/repositories", () => ({ repositories: { knowledge } }));
vi.mock("@/core/query/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError: vi.fn() }),
}));

function page(number: number, name: string) {
  return {
    data: [
      {
        id: String(number),
        name,
        status: "ready",
        size: 100,
        chunks: 3,
        updatedAt: "2026-12-01T12:00:00Z",
      },
    ],
    meta: { page: number, limit: 1, total: 2, totalPages: 2 },
  };
}

it("prevents changes to previous files while the requested page loads", async () => {
  let finish!: () => void;
  knowledge.list
    .mockResolvedValueOnce(page(1, "manual.txt"))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(page(2, "guia.txt"));
        }),
    );
  const user = userEvent.setup();
  renderWithProviders(<KnowledgePanel account="a" canManage />);
  const table = within(await screen.findByRole("table"));
  const remove = table.getByRole("button", { name: "Excluir" });
  expect(remove).toBeEnabled();
  await user.click(screen.getByRole("button", { name: "Próxima" }));
  expect(table.getByText("manual.txt")).toBeVisible();
  expect(remove).toBeDisabled();
  expect(table.getByRole("button", { name: "Substituir" })).toBeDisabled();
  finish();
  await screen.findByText("guia.txt");
  await user.click(table.getByRole("button", { name: "Excluir" }));
  expect(await screen.findByText("Excluir “guia.txt”?")).toBeVisible();
  expect(knowledge.remove).not.toHaveBeenCalled();
});
