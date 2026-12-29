import {
  accountEventKind,
  AI_ACTION_KIND_KEYS,
  type AiActionKind,
  DEFAULT_AGENT_POLICY,
  EMAIL_FORMATS,
  emailTemplateRefusal,
  MARKETPLACE_AGENT_PROFILES,
  MARKETPLACE_AREAS,
  MARKETPLACE_EMAIL_INTENTS,
  MARKETPLACE_KINDS,
  type MarketplaceAgentProfile,
  type MarketplaceKind,
  type PlatformFeature,
} from "@kacto/shared-types";
import { randomUUID } from "node:crypto";
import { CreateAgentDTOSchema } from "@modules/ai-actions/application/dto/agent.dto";
import { assertPolicyAllowed } from "@modules/ai-actions/application/use-case/agents/agent-settings";
import { CreateTagDTOSchema } from "@modules/contacts/application/dto/tag.dto";
import { CreateCustomFieldTemplateDTOSchema } from "@modules/custom-fields/application/dto/custom-field.dto";
import { CreateEmailTemplateDTOSchema } from "@modules/email-marketing/application/dto/email-template.dto";
import { sanitizeEmailHtml } from "@modules/email-marketing/util/email-html-sanitizer";
import { hasOptions } from "@modules/custom-fields/domain/value-object/custom-field-value";
import { CreateLostReasonDTOSchema } from "@modules/pipeline/application/dto/lost-reason.dto";
import { CreatePipelineDTOSchema } from "@modules/pipeline/application/dto/pipeline.dto";
import { SavePipelineStagesDTOSchema } from "@modules/pipeline/application/dto/pipeline-stages.dto";
import {
  contentsOf,
  type MarketplaceAgent,
  type MarketplaceModel,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { MARKETPLACE_MODELS } from "./catalog";

const KEY_PREFIX: Record<MarketplaceKind, string> = {
  kits: "kits",
  pipeline: "pipeline",
  customFields: "customFields",
  lostReasons: "reasons",
  tags: "tags",
  emails: "emails",
  agents: "agents",
};
/** What a kit may not have, and what it always has. */
const IN_KITS = {
  always: ["pipelines", "fieldTemplates", "lostReasons", "tags"],
  sometimes: ["emails", "agents"],
};

const distinct = (labels: string[]) =>
  new Set(labels.map((label) => label.toLowerCase())).size;

/** Who may answer a chat that is with nobody. The others would talk to whoever
 *  writes as if it were their subject: a retention script to a new lead. */
const FIRST_TO_ATTEND = [
  "agents-agenda-e-confirmacoes",
  "agents-atendente-de-assistencia-tecnica",
  "agents-atendente-do-instagram",
  "agents-consultor-de-matriculas",
  "agents-consultor-de-viagens",
  "agents-consultor-solar",
  "agents-corretor-assistente",
  "agents-produtor-de-eventos",
  "agents-recepcao",
  "agents-recrutador",
  "agents-sdr-de-inbound",
  "agents-secretaria-de-clinica",
  "agents-triagem-juridica",
  "agents-vendedor-do-whatsapp",
];
/** What a text talks about, and the modules without which it cannot be done. */
const WORDS: [RegExp, PlatformFeature[]][] = [
  [/etiquet/i, ["TAGS", "CONTACTS"]],
  [/negócio|pipeline|(em uma|escreva a|na) nota\b/i, ["PIPELINE"]],
  [/\b(a|as|na|em cada) conversas?\b/i, ["INBOX"]],
  [/campanha/i, ["EMAIL_MARKETING"]],
  [/instagram/i, ["INSTAGRAM"]],
  [/véspera|agende uma?\b/i, ["SCHEDULED_MESSAGES"]],
];

const isAboutChats = ({ hears }: MarketplaceAgent) =>
  hears.some((type) => accountEventKind(type) === "chat");
const canTalk = ({ policy }: MarketplaceAgent) =>
  policy.send_message !== "blocked";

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
    expect(MARKETPLACE_KINDS.map(count)).toEqual([26, 51, 70, 8, 26, 134, 45]);
    const made = (model: MarketplaceModel) =>
      Object.entries(model)
        .filter(([, value]) => Array.isArray(value) && value.length > 0)
        .map(([piece]) => piece)
        .sort();
    const wanted: Record<Exclude<MarketplaceKind, "kits">, string[]> = {
      pipeline: IN_KITS.always,
      customFields: ["fieldTemplates"],
      lostReasons: ["lostReasons"],
      tags: ["tags"],
      emails: ["emails"],
      agents: ["agents"],
    };
    for (const model of MARKETPLACE_MODELS) {
      const { key, kind } = model;
      if (kind === "kits")
        expect(
          made(model).filter((piece) => !IN_KITS.sometimes.includes(piece)),
          key,
        ).toEqual([...IN_KITS.always].sort());
      else expect(made(model), key).toEqual([...wanted[kind]].sort());
    }
  });

  it("has only pipelines the screens would create", () => {
    for (const { key, kind, name: own, pipelines = [] } of MARKETPLACE_MODELS) {
      const names = pipelines.map(({ name }) => name);
      if (kind === "pipeline") expect(names).toEqual([own]);
      expect(distinct(names), key).toBe(names.length);
      for (const { name, stages } of pipelines) {
        expect(CreatePipelineDTOSchema.safeParse({ name }).success, key).toBe(
          true,
        );
        expect(
          SavePipelineStagesDTOSchema.safeParse({ stages }),
          key,
        ).toMatchObject({ success: true, data: { stages } });
        const steps = ["Base", ...stages.map((each) => each.name), "Concluído"];
        expect(stages.length, key).toBeGreaterThan(0);
        expect(distinct(steps), key).toBe(steps.length);
      }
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

  describe("agents", () => {
    const models = MARKETPLACE_MODELS.filter(({ kind }) => kind === "agents");
    const agents = models.flatMap((model) =>
      (model.agents ?? []).map((agent) => ({ ...agent, key: model.key })),
    );
    const modeOf = (profile: MarketplaceAgentProfile, kind: AiActionKind) =>
      new Set(
        agents
          .filter((agent) => agent.profile === profile)
          .map(({ policy }) => ({ ...DEFAULT_AGENT_POLICY, ...policy })[kind]),
      );

    it("are one each, as the agents screen would create them", () => {
      expect(agents).toHaveLength(models.length);
      expect(agents.map(({ name }) => name)).toEqual(
        models.map(({ name }) => name),
      );
      for (const { key, name, policy, hears, instructions } of agents) {
        const data = {
          name,
          color: 0,
          active: true,
          policy,
          responseWebhookUrl: null,
          hears: Object.fromEntries(hears.map((type) => [type, true])),
          instructions,
        };
        expect(CreateAgentDTOSchema.safeParse(data), key).toMatchObject({
          success: true,
          data,
        });
        expect(() => assertPolicyAllowed(policy), key).not.toThrow();
      }
    });

    it("say how to work, what not to do and when to call a person", () => {
      for (const { key, instructions } of agents)
        for (const part of [
          "Objetivo",
          "Como trabalhar\n1. ",
          "O que não fazer\n- ",
          "Chame uma pessoa quando\n- ",
        ])
          expect(instructions, key).toContain(`\n\n${part}`);
    });

    it("go with models that exist, and never with a kit or another agent", () => {
      const kindOf = new Map(
        MARKETPLACE_MODELS.map(({ key, kind }) => [key, kind]),
      );
      for (const { key, pairs } of agents) {
        expect(new Set(pairs).size, key).toBe(pairs.length);
        for (const pair of pairs)
          expect(
            ["pipeline", "customFields", "lostReasons", "tags", "emails"],
            `${key}: ${pair}`,
          ).toContain(kindOf.get(pair));
      }
    });

    it("need the modules of what they hear", () => {
      const needed = (wanted: string) =>
        agents.filter(({ hears }) =>
          hears.some((type) => accountEventKind(type) === wanted),
        );
      for (const { key, needs } of agents) expect(needs, key).toContain("MCP");
      for (const [kind, feature] of [
        ["deal", "PIPELINE"],
        ["email", "EMAIL_MARKETING"],
      ] as const) {
        expect(needed(kind).length).toBeGreaterThan(0);
        for (const { key, needs } of needed(kind))
          expect(needs, key).toContain(feature);
      }
    });

    it("need the modules their text works with", () => {
      for (const { key, instructions, needs } of agents)
        for (const [word, features] of WORDS)
          if (word.test(instructions))
            expect(needs, `${key}: ${word}`).toEqual(
              expect.arrayContaining(features),
            );
    });

    it("answer a chat that is with nobody only when they are the first to attend", () => {
      expect(
        agents
          .filter(
            (agent) =>
              agent.hearsUnassigned && isAboutChats(agent) && canTalk(agent),
          )
          .map(({ key }) => key)
          .sort(),
      ).toEqual(FIRST_TO_ATTEND);
    });

    it("hear of what is given to them, and the answer to what they write", () => {
      for (const agent of agents) {
        const { key, hears, hearsUnassigned } = agent;
        if (hears.length === 0) continue;
        if (!hearsUnassigned)
          expect(
            hears.some((type) => type.endsWith(".assigned")),
            key,
          ).toBe(true);
        if (canTalk(agent))
          expect(hears, key).toContain("chat.message_received");
      }
    });

    it("know of the deals they get when they follow the stages of theirs", () => {
      for (const { key, hears } of agents)
        if (hears.some((type) => /^deal\.(stage_moved|won|lost)$/.test(type)))
          expect(hears, key).toContain("deal.assigned");
    });

    it("are given the deals they write in when they are not for talking", () => {
      // The API refuses to write in a deal that is with somebody else.
      for (const { key, profile, hears, hearsUnassigned } of agents)
        if (
          profile === "records" &&
          hears.some((type) => type.startsWith("deal."))
        )
          expect(hearsUnassigned, key).toBe(false);
    });

    it("say when their text has something to fill in", () => {
      for (const { key, instructions, hasBlanks } of agents)
        expect(hasBlanks ?? false, key).toBe(instructions.includes("["));
      expect(agents.some(({ hasBlanks }) => hasBlanks)).toBe(true);
    });

    it("do not reach who is in a chat when they are not for talking", () => {
      for (const profile of ["records", "email"] as const)
        for (const kind of ["send_message", "react", "mark_read"] as const)
          expect(modeOf(profile, kind), `${profile}: ${kind}`).toEqual(
            new Set(["blocked"]),
          );
    });

    it("never touch the account itself, whatever the profile", () => {
      for (const profile of MARKETPLACE_AGENT_PROFILES) {
        expect(modeOf(profile, "send_message").size, profile).toBe(1);
        for (const kind of [
          "delete_contacts",
          "remove_deal",
          "disconnect_device",
          "webhooks",
        ] as const)
          expect(modeOf(profile, kind), `${profile}: ${kind}`).toEqual(
            new Set(["blocked"]),
          );
      }
    });

    it("send a campaign only after a person agrees, and only the e-mail ones", () => {
      for (const profile of MARKETPLACE_AGENT_PROFILES)
        expect(modeOf(profile, "send_campaign"), profile).toEqual(
          new Set([profile === "email" ? "approval" : "blocked"]),
        );
    });

    it("that only read do nothing", () => {
      for (const kind of AI_ACTION_KIND_KEYS)
        expect(modeOf("readOnly", kind), kind).toEqual(new Set(["blocked"]));
    });
  });

  describe("kits", () => {
    const kits = MARKETPLACE_MODELS.filter(({ kind }) => kind === "kits");

    it("have only what other models have, each piece once", () => {
      const others = MARKETPLACE_MODELS.filter(({ kind }) => kind !== "kits");
      const names = {
        pipelines: others.flatMap(({ pipelines = [] }) => pipelines),
        emails: others.flatMap(({ emails = [] }) => emails),
        agents: others.flatMap(({ agents = [] }) => agents),
      };
      for (const { key, pipelines = [], emails = [], agents = [] } of kits)
        for (const [all, inside] of [
          [names.pipelines, pipelines],
          [names.emails, emails],
          [names.agents, agents],
        ]) {
          const known = new Set(all?.map(({ name }) => name));
          expect(distinct((inside ?? []).map(({ name }) => name)), key).toBe(
            inside?.length,
          );
          for (const { name } of inside ?? [])
            expect(known.has(name), `${key}: ${name}`).toBe(true);
        }
    });

    it("have at most one agent that answers whoever writes", () => {
      for (const { key, agents = [] } of kits)
        expect(
          agents.filter(
            (agent) =>
              agent.hearsUnassigned && isAboutChats(agent) && canTalk(agent),
          ).length,
          key,
        ).toBeLessThanOrEqual(1);
    });

    it("can have every piece but one left out in one request", () => {
      for (const model of kits) {
        const { kind: _kind, ...pieces } = contentsOf(model);
        expect(Object.values(pieces).flat().length, model.key).toBeLessThan(
          200,
        );
      }
    });

    it("keep an agent to pipelines of the kit only when it hears of loose deals", () => {
      for (const { key, pipelines = [], agents = [] } of kits)
        for (const { name, hears, hearsUnassigned, follows } of agents) {
          const isAbout = (kind: string) =>
            hears.some((type) => accountEventKind(type) === kind);
          const isKept =
            hearsUnassigned &&
            isAbout("deal") &&
            !isAbout("contact") &&
            !isAbout("email");
          expect(follows !== undefined, `${key}: ${name}`).toBe(isKept);
          if (!follows) continue;
          expect(follows.length, `${key}: ${name}`).toBeGreaterThan(0);
          const own = pipelines.map((pipeline) => pipeline.name);
          for (const each of follows) expect(own, key).toContain(each);
        }
    });

    it("say which of their pipelines an agent goes with when they have others", () => {
      for (const { key, pipelines = [], agents = [] } of kits) {
        const own = new Set(pipelines.map((pipeline) => pipeline.name));
        for (const { name, follows, pairs } of agents)
          if (follows && own.size > 1)
            expect(
              MARKETPLACE_MODELS.filter((model) => pairs.includes(model.key))
                .flatMap((model) => model.pipelines ?? [])
                .some((pipeline) => own.has(pipeline.name)),
              `${key}: ${name}`,
            ).toBe(true);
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
