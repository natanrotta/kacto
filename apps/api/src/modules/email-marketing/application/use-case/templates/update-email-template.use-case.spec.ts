import { ErrorCodes } from "@shared/error/error-codes";
import { InMemoryEmailTemplatesRepository } from "@modules/email-marketing/test/in-memory-email-templates.repository";
import { UpdateEmailTemplateUseCase } from "./update-email-template.use-case";

describe("UpdateEmailTemplateUseCase", () => {
  const templates = new InMemoryEmailTemplatesRepository();
  const sut = new UpdateEmailTemplateUseCase(templates);
  const template = templates.seed({ accountId: "a" });

  it("changes what it is given, sanitizing new HTML", async () => {
    await expect(
      sut.execute({
        accountId: "a",
        id: template.id,
        subject: "Novo",
        html: '<img src="x.png" onerror="x()">',
      }),
    ).resolves.toMatchObject({
      subject: "Novo",
      html: '<img src="x.png">',
    });
  });

  it("refuses a new text with a variable Kacto CRM does not know, and only that", async () => {
    await expect(
      sut.execute({ accountId: "a", id: template.id, html: "{{nome}}" }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: ErrorCodes.EMAIL_TEMPLATE_VARIABLE_REFUSED,
      details: { field: "html", reason: "unknown", variables: ["nome"] },
    });
    // One saved before the variables may still be renamed.
    const old = templates.seed({ accountId: "a", subject: "Oi {{nome}}" });
    await expect(
      sut.execute({ accountId: "a", id: old.id, name: "Outro" }),
    ).resolves.toMatchObject({ name: "Outro", subject: "Oi {{nome}}" });
  });

  it("changes the text of a raw text template, and never its format", async () => {
    const raw = templates.seed({
      accountId: "a",
      format: "TEXT",
      html: null,
      text: "Oi",
    });
    await expect(
      sut.execute({ accountId: "a", id: raw.id, text: "1 < 2" }),
    ).resolves.toMatchObject({ format: "TEXT", html: null, text: "1 < 2" });
    for (const [id, body] of [
      [raw.id, { html: "<p>Oi</p>" }],
      [template.id, { text: "Oi" }],
      [template.id, { html: "<p>Oi</p>", text: "Oi" }],
    ] as const) {
      await expect(
        sut.execute({ accountId: "a", id, ...body }),
      ).rejects.toMatchObject({
        statusCode: 422,
        code: ErrorCodes.EMAIL_TEMPLATE_FORMAT_FIXED,
      });
    }
    expect(templates.rows.get(template.id)?.text).toBeNull();
    await expect(
      sut.execute({ accountId: "b", id: raw.id, text: "x" }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("is 404 for another account's template", async () => {
    await expect(
      sut.execute({ accountId: "b", id: template.id, name: "x" }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: ErrorCodes.EMAIL_TEMPLATE_NOT_FOUND,
    });
  });
});
