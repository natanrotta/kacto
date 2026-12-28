import { describe, expect, it } from "vitest";
import { emailPlaceholdersOf } from "./emailPlaceholders";

const of = (changes: { subject?: string; html?: string; text?: string }) =>
  emailPlaceholdersOf({ subject: "Oi", html: null, text: null, ...changes });

describe("emailPlaceholdersOf", () => {
  it("finds each text to replace once, the subject's first", () => {
    expect(
      of({
        subject: "[Desconto] em [seu produto]",
        text: "Oi.\n\nO [seu produto] mudou. Fale com [seu\nnome].",
      }),
    ).toEqual(["Desconto", "seu produto", "seu nome"]);
  });

  it("reads HTML as its reader does, addresses included", () => {
    expect(
      of({
        html: `<html><head><style>a[href] { color: red }</style></head><body>
          <!-- [comentário] -->
          <p class="w-[600px]">Use o <b>[cupom</b> de maio]</p>
          <a href="[link]">Ver [produto]</a><img src="[foto]" alt="">
          <a href="https://x.com/?filtro[nome]=a">Lista</a>
          <style>.x[data-y] {}</style>
        </body></html>`,
      }),
    ).toEqual(["cupom de maio", "produto", "link", "foto"]);
  });

  it("does not take a note, an empty pair or a variable for one", () => {
    expect(
      of({ text: 'Veja [1] e []. Oi, {{contato.nome | "tudo bem"}}' }),
    ).toEqual([]);
  });
});
