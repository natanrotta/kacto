import { ErrorCodes } from "@shared/error/error-codes";
import { InMemoryEmailTemplatesRepository } from "@modules/email-marketing/test/in-memory-email-templates.repository";
import { CreateEmailTemplateUseCase } from "./create-email-template.use-case";

describe("CreateEmailTemplateUseCase", () => {
  it("saves the HTML sanitized, with its variables", async () => {
    const templates = new InMemoryEmailTemplatesRepository();
    const created = await new CreateEmailTemplateUseCase(templates).execute({
      accountId: "a",
      name: "Convite",
      subject: "Oi {{contato.nome}}",
      format: "HTML",
      text: null,
      html: '<p onclick="x()">Oi</p><script>alert(1)</script><a href="https://x.com">{{contato.nome}}</a>',
    });
    expect(created).toMatchObject({
      name: "Convite",
      subject: "Oi {{contato.nome}}",
      html: '<p>Oi</p><a href="https://x.com">{{contato.nome}}</a>',
    });
    expect(templates.rows.get(created.id)?.accountId).toBe("a");
  });

  it("saves raw text as it is, never read as HTML", async () => {
    const templates = new InMemoryEmailTemplatesRepository();
    const text = "Oi, {{contato.nome}}!\n\n1 < 2 & <b>nada</b> some.";
    await expect(
      new CreateEmailTemplateUseCase(templates).execute({
        accountId: "a",
        name: "Convite",
        subject: "Oi",
        format: "TEXT",
        html: null,
        text,
      }),
    ).resolves.toMatchObject({ format: "TEXT", html: null, text });
  });

  it("refuses in raw text the variable it cannot fill too", async () => {
    await expect(
      new CreateEmailTemplateUseCase(
        new InMemoryEmailTemplatesRepository(),
      ).execute({
        accountId: "a",
        name: "Convite",
        subject: "Oi",
        format: "TEXT",
        html: null,
        text: "Oi, {{contato.cargo}}",
      }),
    ).rejects.toMatchObject({
      code: ErrorCodes.EMAIL_TEMPLATE_VARIABLE_REFUSED,
      details: { field: "text", variables: ["contato.cargo"] },
    });
  });

  it.each([
    [{ subject: "Oi {{contato.cargo}}" }, "subject", "contato.cargo"],
    [{ html: "<p>{{contato.<b>nome</b>}}</p>" }, "html", "{{contato."],
    [{ subject: "{{contato.nome}}" }, "subject", "contato.nome"],
  ])("refuses a variable it cannot fill: %j", async (bad, field, name) => {
    const templates = new InMemoryEmailTemplatesRepository();
    await expect(
      new CreateEmailTemplateUseCase(templates).execute({
        accountId: "a",
        name: "Convite",
        subject: "Oi",
        format: "HTML",
        text: null,
        html: "<p>Oi</p>",
        ...bad,
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: ErrorCodes.EMAIL_TEMPLATE_VARIABLE_REFUSED,
      details: { field, variables: [name] },
    });
    expect(templates.rows.size).toBe(0);
  });
});
