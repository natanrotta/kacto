import {
  EMAIL_FORMATS,
  emailTemplateRefusal,
  MARKETPLACE_AREAS,
  MARKETPLACE_EMAIL_INTENTS,
  MARKETPLACE_KINDS,
  type MarketplaceKind,
} from "@pingo/shared-types";
import { randomUUID } from "node:crypto";
import { CreateTagDTOSchema } from "@modules/contacts/application/dto/tag.dto";
import { CreateCustomFieldTemplateDTOSchema } from "@modules/custom-fields/application/dto/custom-field.dto";
import { CreateEmailTemplateDTOSchema } from "@modules/email-marketing/application/dto/email-template.dto";
import { sanitizeEmailHtml } from "@modules/email-marketing/util/email-html-sanitizer";
import { hasOptions } from "@modules/custom-fields/domain/value-object/custom-field-value";
import { CreateLostReasonDTOSchema } from "@modules/pipeline/application/dto/lost-reason.dto";
import { CreatePipelineDTOSchema } from "@modules/pipeline/application/dto/pipeline.dto";
import { SavePipelineStagesDTOSchema } from "@modules/pipeline/application/dto/pipeline-stages.dto";
import { MARKETPLACE_MODELS } from "./catalog";

const KEY_PREFIX: Record<MarketplaceKind, string> = {
  pipeline: "pipeline",
  customFields: "customFields",
  lostReasons: "reasons",
  tags: "tags",
  emails: "emails",
};

const distinct = (labels: string[]) =>
  new Set(labels.map((label) => label.toLowerCase())).size;

/** The catalog is content: what the screens would refuse breaks here. */
describe("marketplace catalog", () => {
  it("has a stable key, a name and a description for each model", () => {
    const keys = MARKETPLACE_MODELS.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { key, kind, area, name, description } of MARKETPLACE_MODELS) {
      expect(key).toMatch(new RegExp(`^${KEY_PREFIX[kind]}-[a-z0-9-]{1,60}$`));
      expect(MARKETPLACE_KINDS).toContain(kind);
      expect(MARKETPLACE_AREAS).toContain(area);
      expect(name.trim()).toBe(name);
      expect(name.length).toBeGreaterThan(0);
      expect(description.length).toBeGreaterThan(0);
    }
  });

  it("does not repeat a name within a kind", () => {
    const names = MARKETPLACE_MODELS.map(
      ({ kind, name }) => `${kind}:${name.toLowerCase()}`,
    );
    expect(new Set(names).size).toBe(names.length);
  });

  it("has only tags the tags screen would create, once per model", () => {
    for (const { key, tags = [] } of MARKETPLACE_MODELS) {
      for (const tag of tags)
        expect(CreateTagDTOSchema.safeParse(tag), key).toMatchObject({
          success: true,
          data: tag,
        });
      expect(distinct(tags.map(({ label }) => label)), key).toBe(tags.length);
    }
  });

  it("gives a label one color in the whole catalog", () => {
    const colors = new Map<string, string>();
    for (const { key, tags = [] } of MARKETPLACE_MODELS) {
      for (const { label, color } of tags) {
        const known = colors.get(label.toLowerCase()) ?? color;
        expect(color, `${label} in ${key}`).toBe(known);
        colors.set(label.toLowerCase(), color);
      }
    }
  });

  it("has the whole set of each kind, and what each kind is made of", () => {
    const count = (wanted: MarketplaceKind) =>
      MARKETPLACE_MODELS.filter(({ kind }) => kind === wanted).length;
    expect(MARKETPLACE_KINDS.map(count)).toEqual([51, 70, 8, 26, 134]);
    const has = (pieces: unknown[] | undefined) => (pieces?.length ?? 0) > 0;
    for (const model of MARKETPLACE_MODELS) {
      const { key, kind } = model;
      expect(
        {
          stages: has(model.stages),
          fieldTemplates: has(model.fieldTemplates),
          lostReasons: has(model.lostReasons),
          tags: has(model.tags),
          emails: has(model.emails),
        },
        key,
      ).toEqual({
        stages: kind === "pipeline",
        fieldTemplates: kind === "pipeline" || kind === "customFields",
        lostReasons: kind === "pipeline" || kind === "lostReasons",
        tags: kind === "pipeline" || kind === "tags",
        emails: kind === "emails",
      });
    }
  });

  it("has only pipelines the screens would create", () => {
    for (const { key, name, stages } of MARKETPLACE_MODELS) {
      if (!stages) continue;
      expect(CreatePipelineDTOSchema.safeParse({ name }).success, key).toBe(
        true,
      );
      expect(
        SavePipelineStagesDTOSchema.safeParse({ stages }),
        key,
      ).toMatchObject({ success: true, data: { stages } });
      const names = ["Base", ...stages.map((each) => each.name), "Concluído"];
      expect(stages.length, key).toBeGreaterThan(0);
      expect(distinct(names), key).toBe(names.length);
    }
  });

  it("has only custom fields the screens would create", () => {
    for (const { key, kind, name, fieldTemplates = [] } of MARKETPLACE_MODELS) {
      expect(distinct(fieldTemplates.map((each) => each.name)), key).toBe(
        fieldTemplates.length,
      );
      if (kind === "customFields")
        expect(fieldTemplates.map((each) => each.name)).toEqual([name]);
      for (const { record, fields, ...data } of fieldTemplates) {
        expect(["contact", "deal"], key).toContain(record);
        expect(
          CreateCustomFieldTemplateDTOSchema.safeParse({
            name: data.name,
            description: data.description,
            fields: fields.map(({ options, ...field }) => ({
              ...field,
              options: options?.map((label) => ({ id: randomUUID(), label })),
            })),
          }),
          `${key}: ${data.name}`,
        ).toMatchObject({ success: true, data: { name: data.name } });
        expect(distinct(fields.map(({ label }) => label)), key).toBe(
          fields.length,
        );
        for (const { label, type, options } of fields)
          expect(options !== undefined, `${key}: ${label}`).toBe(
            hasOptions(type),
          );
      }
    }
  });

  it("warns about each model that asks for a document, health or income", () => {
    const sensitive = MARKETPLACE_MODELS.filter(
      ({ kind, fieldTemplates = [] }) =>
        kind === "customFields" && fieldTemplates.some((t) => t.isSensitive),
    );
    expect(sensitive.map(({ name }) => name).sort()).toEqual([
      "Cadastro de aluno",
      "Cadastro de paciente",
      "Candidato",
      "Crédito ou consórcio",
      "Dados de faturamento",
      "Procedimento",
    ]);
  });

  describe("e-mails", () => {
    const models = MARKETPLACE_MODELS.filter(({ kind }) => kind === "emails");

    it("are saved as they are written, with variables that exist", () => {
      for (const { key, intent, emails = [] } of models) {
        expect(MARKETPLACE_EMAIL_INTENTS, key).toContain(intent);
        expect(distinct(emails.map(({ name }) => name)), key).toBe(
          emails.length,
        );
        for (const { day: _day, format, html, text, ...email } of emails) {
          const body = format === "HTML" ? { html } : { text };
          expect(
            CreateEmailTemplateDTOSchema.safeParse({ ...email, ...body }),
            key,
          ).toEqual({
            success: true,
            data: { ...email, format, html, text },
          });
          expect(
            emailTemplateRefusal({ subject: email.subject, html, text }),
            key,
          ).toBeNull();
          if (html) expect(sanitizeEmailHtml(html), key).toBe(html);
        }
      }
    });

    it("mark what is missing in a way the screen can point at", () => {
      for (const { key, emails = [] } of models)
        for (const { subject, html, text } of emails) {
          const marks = `${subject}\n${html ?? text}`;
          const inside = [...marks.matchAll(/\[([^[\]]*)\]/g)].map(
            ([, words = ""]) => words,
          );
          expect(marks.match(/[[\]]/g) ?? [], key).toHaveLength(
            inside.length * 2,
          );
          for (const words of inside)
            expect(words, key).toMatch(/^(?=.*\p{L})[^<>\n]{1,80}$/u);
        }
    });

    it("give each answer of a scale an address of its own", () => {
      const answersOf = (key: string) => {
        const html =
          models.find((model) => model.key === key)?.emails?.[0]?.html ?? "";
        return [...html.matchAll(/href="(\[link da (?:nota|resposta)[^"]*)"/g)];
      };
      for (const [key, answers] of [
        ["emails-pesquisa-de-satisfacao", 4],
        ["emails-nota-de-0-a-10", 11],
        ["emails-avalie-sua-compra", 5],
      ] as const) {
        const links = answersOf(key).map(([, link]) => link);
        expect(links, key).toHaveLength(answers);
        expect(new Set(links).size, key).toBe(answers);
      }
    });

    it("do not pretend to answer or to forward", () => {
      for (const { key, emails = [] } of models)
        for (const { subject } of emails)
          expect(subject, key).not.toMatch(/^\s*(re|fw|fwd|enc|res)\s*:/i);
    });

    it("are 54 in raw text and 68 in HTML, one each", () => {
      const single = models.filter(({ emails = [] }) => emails.length === 1);
      expect(
        EMAIL_FORMATS.map(
          (wanted) =>
            single.filter(
              ({ emails: [email] = [] }) => email?.format === wanted,
            ).length,
        ),
      ).toEqual([68, 54]);
      for (const { name, emails: [email] = [] } of single) {
        expect(email?.name).toBe(name);
        expect(email).not.toHaveProperty("day");
      }
    });

    it("come in 12 series, numbered and with the day of each", () => {
      const series = models.filter(({ emails = [] }) => emails.length > 1);
      expect(series).toHaveLength(12);
      for (const { key, name, emails = [] } of series) {
        const days = emails.map(({ day = -1 }) => day);
        expect(days, key).toEqual([...new Set(days)].sort((a, b) => a - b));
        expect(days[0], key).toBeGreaterThanOrEqual(0);
        emails.forEach((email, index) =>
          expect(email.name).toMatch(
            new RegExp(`^${name} · ${index + 1}\\. \\S`),
          ),
        );
      }
    });
  });

  it("has only lost reasons the screens would create, written one way", () => {
    const written = new Map<string, string>();
    for (const { key, lostReasons = [] } of MARKETPLACE_MODELS) {
      expect(distinct(lostReasons), key).toBe(lostReasons.length);
      for (const label of lostReasons) {
        expect(CreateLostReasonDTOSchema.safeParse({ label }), key).toEqual({
          success: true,
          data: { label },
        });
        const known = written.get(label.toLowerCase()) ?? label;
        expect(label, key).toBe(known);
        written.set(label.toLowerCase(), label);
      }
    }
  });
});
