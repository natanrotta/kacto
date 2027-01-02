import { ChakraProvider } from "@chakra-ui/react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { system } from "./theme";

vi.mock("./motion/gsap", () => ({
  useMotion: vi.fn(),
  refreshScroll: vi.fn(),
}));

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
        /^#(inicio|plataforma|produto|implementacao|duvidas|lista|dia|natan|rotina|comparativo)$/,
      );
      expect(document.getElementById(a.hash.slice(1))).not.toBeNull();
    }
    expect(container.querySelector("#inicio video")).not.toHaveAttribute("src");
    expect(screen.queryByRole("button", { name: /Pausar vídeo/ })).toBeNull();
  });

  it("keeps the opening badge and section labels out of the main content", () => {
    mount();
    const main = within(screen.getByRole("main"));
    for (const label of [
      "Plataforma de operação com IA",
      "Por que o Kacto?",
      "Como funciona",
      "Dúvidas frequentes",
    ]) {
      expect(main.queryByText(label)).toBeNull();
    }
    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent("Plataforma de operação com IA");
    expect(
      within(footer).getByRole("link", { name: "Dúvidas frequentes" }),
    ).toHaveAttribute("href", "#duvidas");
  });

  it.each([
    ["pt", "pt-BR", "Por que o Kacto?", "tarifas da Meta"],
    ["en", "en", "Why Kacto?", "Meta fees"],
    ["es", "es", "¿Por qué Kacto?", "tarifas de Meta"],
  ])(
    "offers the dedicated platform film on demand in %s",
    (lang, locale, name, fees) => {
      window.history.replaceState(null, "", "/?lang=" + lang);
      const { container } = mount();
      const video = screen.getByLabelText(name, { selector: "video" });
      expect(video).toHaveAttribute("preload", "none");
      expect(video).not.toHaveAttribute("autoplay");
      expect(video).toHaveAttribute(
        "src",
        expect.stringContaining("/" + lang + "/platform.mp4"),
      );
      const track = video.querySelector('track[kind="captions"]');
      expect(track).toHaveAttribute("srclang", locale);
      expect(track).toHaveAttribute(
        "src",
        expect.stringContaining("/" + lang + "/platform.vtt"),
      );
      expect(container.querySelector("#plataforma")).toHaveTextContent(fees);
      expect(container.querySelector("#produto video")).toHaveAttribute(
        "src",
        expect.stringContaining("/" + lang + "/inbox.mp4"),
      );
    },
  );

  it("keeps captions enabled when switching the playing film to another language", () => {
    const tracks = { pt: { mode: "disabled" }, en: { mode: "disabled" } };
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);
    vi.spyOn(
      HTMLMediaElement.prototype,
      "textTracks",
      "get",
    ).mockImplementation(function (this: HTMLMediaElement) {
      if (!this.querySelector("track")) return [] as unknown as TextTrackList;
      return [
        this.src.includes("/en/") ? tracks.en : tracks.pt,
      ] as unknown as TextTrackList;
    });
    mount();
    const film = screen.getByLabelText("Por que o Kacto?", {
      selector: "video",
    });
    Object.defineProperty(film, "paused", { value: false });
    tracks.pt.mode = "showing";
    window.history.pushState(null, "", "/?lang=en");
    fireEvent.popState(window);
    const next = screen.getByLabelText("Why Kacto?", {
      selector: "video",
    }) as HTMLVideoElement;
    expect(next).not.toBe(film);
    expect(tracks.en.mode).toBe("showing");
    expect(play.mock.instances).toContain(next);
  });

  it("retries a failed playback, pauses for the contact dialog and offers replay", async () => {
    const user = userEvent.setup();
    mount();
    const film = screen.getByLabelText("Por que o Kacto?", {
      selector: "video",
    }) as HTMLVideoElement;
    const play = vi
      .spyOn(film, "play")
      .mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError"))
      .mockResolvedValue(undefined);
    const pause = vi.spyOn(film, "pause");
    const watch = { name: "Assistir · Por que o Kacto?" };
    screen.getByRole("button", watch).focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível abrir o vídeo.",
    );
    await user.click(
      screen.getByRole("button", { name: "Tentar de novo · Por que o Kacto?" }),
    );
    expect(play).toHaveBeenCalledTimes(2);
    fireEvent.play(film);
    fireEvent.playing(film);
    expect(film).toHaveAttribute("controls");
    expect(film).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", watch)).toBeNull();
    pause.mockClear();
    await user.click(screen.getByRole("link", { name: "Vamos conversar" }));
    expect(pause.mock.instances).toContain(film);
    fireEvent.pause(film);
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Fechar",
      }),
    );
    fireEvent.ended(film);
    expect(await screen.findByRole("button", watch)).toBeInTheDocument();
  });

  it("keeps the time of day when switching between sales and support", async () => {
    const user = userEvent.setup();
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    mount();
    const day = within(screen.getByRole("region", { name: "Na prática" }));
    await user.click(day.getByRole("button", { name: "Suporte" }));
    await waitFor(() =>
      expect(day.getByText(/irrigação do jardim/)).toBeVisible(),
    );
    await user.click(day.getByRole("button", { name: /19:06/ }));
    expect(day.getByText(/Pedro encerra/)).toBeInTheDocument();
    await user.click(day.getByRole("button", { name: "Vendas" }));
    expect(
      day.getByRole("button", { name: /19:06.*Marina/, pressed: true }),
    ).toBeVisible();
    expect(request).not.toHaveBeenCalled();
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
    screen
      .getByRole("button", { name: /^Atendimento /, pressed: true })
      .focus();
    await user.keyboard("{ArrowRight}");
    expect(
      screen.getByRole("button", { name: /^Contatos /, pressed: true }),
    ).toHaveFocus();
    expect(
      screen.getByLabelText("Contatos", { selector: "video" }),
    ).toHaveAttribute("src", expect.stringContaining("/pt/people.mp4"));
    await user.click(
      screen.getByRole("button", { name: /Quem mantém a plataforma/ }),
    );
    expect(
      screen.getByRole("button", { name: /O que minha empresa recebe/ }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByRole("button", { name: /Quem mantém a plataforma/ }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("lets visitors finish and replay the example without submitting any data", async () => {
    const user = userEvent.setup();
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    mount();
    const deal = within(
      screen.getByRole("group", {
        name: /Demonstração interativa · Jardim do escritório/,
      }),
    );
    const win = deal.getByRole("button", { name: "Marcar como ganho" });
    win.focus();
    await user.keyboard("{Enter}");
    expect(deal.getByText("Negócio ganho")).toBeInTheDocument();
    await user.click(
      deal.getByRole("button", { name: "Repetir demonstração" }),
    );
    expect(deal.getByText("Adorei, vamos fechar!")).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it("shows both forms without collecting leads in review builds", async () => {
    vi.stubEnv("MODE", "review");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    mount();
    await userEvent.click(
      screen.getByRole("link", { name: "Vamos conversar" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Prévia para revisão");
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
    await user.click(screen.getByRole("link", { name: "Vamos conversar" }));
    const dialog = await screen.findByRole("dialog");
    fill(dialog);
    const button = within(dialog).getByRole("button", {
      name: "Quero conversar",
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
      source: "header",
      name: "Ana Silva",
      email: "ana@example.org",
      phone: "+5511988881234",
      utm: { source: "evento" },
    });
    expect(window.location.pathname).toBe("/");
  });
  it("keeps extra phone digits visible instead of registering a different number", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    mount();
    fill(document.body);
    const phone = screen.getByLabelText("WhatsApp");
    fireEvent.change(phone, { target: { value: "119888812349" } });
    await userEvent.click(
      screen.getByRole("button", { name: "Quero conversar" }),
    );
    expect(phone).toHaveValue("119888812349");
    expect(phone).toHaveFocus();
    expect(request).not.toHaveBeenCalled();
  });
  it("focuses the first invalid field, preserves values on failure and allows retry", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ ok: true, data: null }));
    vi.stubGlobal("fetch", request);
    mount();
    const submit = screen.getByRole("button", {
      name: "Quero conversar",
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
