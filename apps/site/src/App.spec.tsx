import { ChakraProvider } from "@chakra-ui/react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { system } from "./theme";

vi.mock("./motion/gsap", () => ({ useMotion: vi.fn() }));

function mount() {
  return render(
    <ChakraProvider value={system}>
      <App />
    </ChakraProvider>,
  );
}
function fill(root: HTMLElement) {
  for (const [label, value] of [
    ["Nome", " Ana Silva "],
    ["E-mail", "ANA@EXAMPLE.ORG"],
    ["WhatsApp", "(11) 98888-1234"],
  ]) {
    fireEvent.change(within(root).getByLabelText(label), { target: { value } });
  }
}

describe("Kacto site", () => {
  it("offers only site anchors and respects reduced motion", () => {
    const matchMedia = window.matchMedia;
    vi.spyOn(window, "matchMedia").mockImplementation((media) => ({
      ...matchMedia(media),
      matches: media.includes("reduced-motion"),
    }));
    const { container } = mount();
    for (const a of container.querySelectorAll("a")) {
      expect(a.getAttribute("href")).toMatch(
        /^#(inicio|produto|implementacao|duvidas|lista)$/,
      );
    }
    expect(container.querySelector("#inicio video")).not.toHaveAttribute("src");
    expect(screen.queryByRole("button", { name: /Pausar vídeo/ })).toBeNull();
  });

  it("opens the inline form when a visitor follows a direct campaign link", () => {
    window.history.replaceState(null, "", "/?utm_source=evento#lista");
    const targets: string[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      targets.push(this.id);
    });
    mount();
    expect(targets).toEqual(["lista"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("switches demonstrations by keyboard and opens one answer at a time", async () => {
    const user = userEvent.setup();
    mount();
    screen.getByRole("tab", { name: "Conversas" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Agentes de IA" })).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("Agentes de IA");
    await user.click(screen.getByRole("button", { name: /O que fica/ }));
    expect(
      screen.getByRole("button", { name: /O que eu pago/ }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: /O que fica/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("shows both forms without collecting leads in review builds", async () => {
    vi.stubEnv("MODE", "review");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    mount();
    await userEvent.click(
      screen.getByRole("link", { name: "Entrar na lista de espera" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("apenas para visualização");
    const forms = document.querySelectorAll("form");
    expect(forms).toHaveLength(2);
    for (const form of forms) {
      expect(form).toHaveTextContent("As inscrições ainda estão fechadas");
      for (const control of form.elements) expect(control).toBeDisabled();
      fireEvent.submit(form);
      expect(form).not.toHaveTextContent("Informe seu nome");
    }
    expect(request).not.toHaveBeenCalled();
  });

  it("posts the dialog once, with attribution, and stays on the site", async () => {
    const user = userEvent.setup();
    vi.stubEnv("VITE_API_URL", "");
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ ok: true, data: null }));
    vi.stubGlobal("fetch", request);
    window.history.replaceState(null, "", "/?utm_source=evento&secret=no");
    mount();
    await user.click(
      screen.getByRole("link", { name: "Entrar na lista de espera" }),
    );
    const dialog = await screen.findByRole("dialog");
    fill(dialog);
    const button = within(dialog).getByRole("button", {
      name: "Entrar na lista de espera",
    });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "Você está na lista!",
    );
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(
      "/api/public/site-leads",
      expect.objectContaining({ method: "POST", credentials: "omit" }),
    );
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({
      source: "hero",
      name: "Ana Silva",
      email: "ana@example.org",
      phone: "+5511988881234",
      utm: { source: "evento" },
    });
    expect(window.location.pathname).toBe("/");
  });
  it("focuses the first invalid field, preserves values on failure and allows retry", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ ok: true, data: null }));
    vi.stubGlobal("fetch", request);
    mount();
    const submit = screen.getByRole("button", {
      name: "Entrar na lista de espera",
    });
    fireEvent.click(submit);
    expect(screen.getByLabelText("Nome")).toHaveFocus();
    expect(request).not.toHaveBeenCalled();
    fill(document.body);
    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível confirmar",
    );
    expect(screen.getByLabelText("E-mail")).toHaveValue("ANA@EXAMPLE.ORG");
    fireEvent.click(submit);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Você está na lista!",
    );
    expect(JSON.parse(request.mock.calls[1][1].body).source).toBe("cta");
  });
});
