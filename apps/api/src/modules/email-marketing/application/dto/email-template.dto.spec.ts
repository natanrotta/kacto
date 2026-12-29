import type { z } from "zod";
import type {
  CreateEmailTemplateRequestDTO,
  UpdateEmailTemplateRequestDTO,
} from "@pingo/shared-types";
import {
  CreateEmailTemplateDTOSchema,
  UpdateEmailTemplateDTOSchema,
} from "./email-template.dto";

const valid = {
  name: "Convite",
  subject: "Oi {{nome}}",
  html: "<p>Oi</p>",
};

describe("CreateEmailTemplateDTOSchema", () => {
  it("trims the name and the subject", () => {
    expect(
      CreateEmailTemplateDTOSchema.parse({
        ...valid,
        name: " Convite ",
        subject: " Oi {{nome}} ",
      }),
    ).toEqual({ ...valid, format: "HTML", text: null });
  });

  it("takes raw text instead, as it goes out", () => {
    const { html: _html, ...rest } = valid;
    expect(
      CreateEmailTemplateDTOSchema.parse({
        ...rest,
        text: "Oi, tudo bem?\r\n\r\n\tUm <teste> & só\u0007.\rFim\u0085",
      }),
    ).toEqual({
      ...rest,
      format: "TEXT",
      html: null,
      text: "Oi, tudo bem?\n\n\tUm <teste> & só.\nFim",
    });
    expect(
      CreateEmailTemplateDTOSchema.safeParse({
        ...rest,
        text: "x".repeat(20_000),
      }).success,
    ).toBe(true);
  });

  it("takes HTML of exactly 512 KB", () => {
    const html = "é".repeat(256 * 1024);
    expect(
      CreateEmailTemplateDTOSchema.safeParse({
        ...valid,
        html,
      }).success,
    ).toBe(true);
  });

  it.each<[string, Record<string, unknown>]>([
    ["no name", { ...valid, name: " " }],
    ["a long name", { ...valid, name: "x".repeat(121) }],
    ["a long subject", { ...valid, subject: "x".repeat(201) }],
    ["a subject in two lines", { ...valid, subject: "a\nb" }],
    ["a subject with a control character", { ...valid, subject: "a\u0007b" }],
    ["a subject with a bidi mark", { ...valid, subject: "a\u202eb" }],
    [
      "a button link (no longer a field)",
      { ...valid, ctaUrl: "https://x.com" },
    ],
    ["a preheader (no longer a field)", { ...valid, preheader: "Veja" }],
    ["no HTML", { ...valid, html: "" }],
    ["HTML past 512 KB", { ...valid, html: "é".repeat(256 * 1024 + 1) }],
    ["another field", { ...valid, accountId: "x" }],
    ["two bodies", { ...valid, text: "Oi" }],
    ["no body at all", { name: "Convite", subject: "Oi" }],
    ["a format named by the caller", { ...valid, format: "HTML" }],
    ["a blank text", { name: "a", subject: "b", text: " \n\t " }],
    [
      "a text past 20,000 characters",
      { name: "a", subject: "b", text: "x".repeat(20_001) },
    ],
  ])("refuses %s", (_label, body) => {
    expect(CreateEmailTemplateDTOSchema.safeParse(body).success).toBe(false);
  });

  it("accepts the body the shared contract declares", () => {
    expectTypeOf<CreateEmailTemplateRequestDTO>().toExtend<
      z.input<typeof CreateEmailTemplateDTOSchema>
    >();
  });
});

describe("UpdateEmailTemplateDTOSchema", () => {
  it("takes any field", () => {
    expect(UpdateEmailTemplateDTOSchema.parse({ name: "Novo" })).toEqual({
      name: "Novo",
    });
    expect(UpdateEmailTemplateDTOSchema.parse({ html: "<p>a</p>" })).toEqual({
      html: "<p>a</p>",
    });
    expect(UpdateEmailTemplateDTOSchema.parse({ text: "a\r\nb" })).toEqual({
      text: "a\nb",
    });
  });

  it("refuses an empty change", () => {
    expect(UpdateEmailTemplateDTOSchema.safeParse({}).success).toBe(false);
  });

  it("accepts exactly the body the shared contract declares", () => {
    expectTypeOf<
      z.input<typeof UpdateEmailTemplateDTOSchema>
    >().toEqualTypeOf<UpdateEmailTemplateRequestDTO>();
  });
});
