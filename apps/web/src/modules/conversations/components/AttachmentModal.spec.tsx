import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { AttachmentModal } from "./AttachmentModal";

describe("AttachmentModal", () => {
  it("shows channel limits and validates drops before attaching a single file", async () => {
    const onAttach = vi.fn();
    renderWithProviders(
      <AttachmentModal
        channel="WHATSAPP_OFFICIAL"
        onAttach={onAttach}
        onClose={vi.fn()}
      />,
    );
    const zone = screen.getByRole("button", { name: /Arraste/ });
    const attach = screen.getByRole("button", { name: "Anexar" });
    expect(screen.getByText(/JPG.*PNG.*5 MB/)).toBeVisible();
    expect(attach).toBeDisabled();
    const image = new File(["test"], "foto.jpg", { type: "image/jpeg" });
    const drop = (...files: File[]) =>
      fireEvent.drop(zone, { dataTransfer: { files } });
    drop(image, image);
    expect(screen.getByRole("alert")).toHaveTextContent(/um arquivo por vez/);
    drop(new File([], "foto.jpg", { type: "image/jpeg" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/vazio/);
    drop(new File(["bad"], "file.exe", { type: "application/octet-stream" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/tipo de arquivo/);
    const large = new File(["x"], "large.jpg", { type: "image/jpeg" });
    Object.defineProperty(large, "size", { value: 6 * 1024 * 1024 });
    drop(large);
    expect(screen.getByRole("alert")).toHaveTextContent("5 MB");
    expect(attach).toBeDisabled();
    drop(image);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onAttach).not.toHaveBeenCalled();
    await userEvent.click(attach);
    expect(onAttach).toHaveBeenCalledWith(image);
  });
});
