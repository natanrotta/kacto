import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "dotenv";
import { envObjectSchema, envSchema } from "./schema";

/**
 * The env templates are the operator-facing contract: every variable the
 * schema knows must be documented in each of them (active or commented out),
 * and they must not carry keys the schema no longer reads. Both directions
 * drifted before this gate existed — first in the local template, then in the
 * production one.
 */
const API_ROOT = path.resolve(__dirname, "../../..");
const REPO_ROOT = path.resolve(API_ROOT, "../..");

const TEMPLATES = [
  {
    name: "apps/api/.env.example",
    file: path.join(API_ROOT, ".env.example"),
    // Keys a template may carry that the app itself never reads.
    extraKeys: [] as string[],
  },
  {
    name: "infra/.env.prod.example",
    file: path.join(REPO_ROOT, "infra/.env.prod.example"),
    // Read by apps/api/docker-entrypoint.sh, not by the app.
    extraKeys: ["RUN_MIGRATIONS"],
  },
];

// `KEY=value` or a commented-out default `# KEY=value`.
const DOCUMENTED_LINE = /^\s*#?\s*([A-Z][A-Z0-9_]*)=/;

function documentedKeys(file: string): string[] {
  const keys: string[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = DOCUMENTED_LINE.exec(line);
    if (match) keys.push(match[1]!);
  }
  return keys;
}

describe.each(TEMPLATES)("$name ↔ env schema", ({ file, extraKeys }) => {
  const keys = documentedKeys(file);
  const documented = new Set(keys);
  const schemaKeys = Object.keys(envObjectSchema.shape);

  it("lists each setting once, including commented defaults", () => {
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });

  it("documents every variable the schema reads", () => {
    const undocumented = schemaKeys.filter((key) => !documented.has(key));
    expect(undocumented).toEqual([]);
  });

  it("carries no variable the schema no longer reads", () => {
    const stale = [...documented].filter(
      (key) => !(key in envObjectSchema.shape) && !extraKeys.includes(key),
    );
    expect(stale).toEqual([]);
  });
});

describe("apps/api/.env.e2e.example", () => {
  it("boots independently of local credentials with external channels off", () => {
    const file = path.join(API_ROOT, ".env.e2e.example");
    const values = parse(readFileSync(file));
    expect(
      Object.keys(values).filter((key) => !(key in envObjectSchema.shape)),
    ).toEqual([]);
    expect(envSchema.parse(values)).toMatchObject({
      DEV_QUICK_LOGIN_ENABLED: false,
      WHATSAPP_ENABLED: false,
      WHATSAPP_OFFICIAL_ENABLED: false,
      INSTAGRAM_ENABLED: false,
      RESEND_API_KEY: "",
      OPENAI_API_KEY: undefined,
    });
  });
});

describe("infra/.env.prod.example — production defaults", () => {
  const active = parse(readFileSync(TEMPLATES[1]!.file));

  it("runs production with WhatsApp on, through the private connector", () => {
    expect(active["NODE_ENV"]).toBe("production");
    expect(active["WHATSAPP_ENABLED"]).toBe("true");
    expect(active["CONNECTOR_URL"]).toBe("http://connector:4455");
  });

  it("boots with the host-generated secrets and no optional providers", () => {
    const settings = envSchema.parse({
      ...active,
      API_PUBLIC_URL: "https://api.example.com",
      FRONTEND_URL: "https://app.example.com",
      ALLOWED_ORIGIN: "https://app.example.com",
      COOKIE_DOMAIN: ".example.com",
      MAIL_FROM: "Kacto CRM <no-reply@example.com>",
      DATABASE_URL: "postgresql://kacto:fixture@db:5432/kacto",
      REDIS_PASSWORD: "fixture",
      JWT_SECRET: "j".repeat(48),
      MESSAGE_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
      CONNECTOR_TOKEN: "c".repeat(32),
    });
    expect(settings.WHATSAPP_OFFICIAL_ENABLED).toBe(false);
    expect(settings.INSTAGRAM_ENABLED).toBe(false);
    expect(settings.RESEND_API_KEY).toBe("");
    expect(settings.GOOGLE_CLIENT_ID).toBe("");
    expect(settings.BUGSNAG_API_KEY).toBe("");
    expect(settings.R2_BUCKET).toBeUndefined();
    expect(settings.OPENAI_API_KEY).toBeUndefined();
  });

  it("never enables the passwordless dev login", () => {
    expect(active["DEV_QUICK_LOGIN_ENABLED"]).toBe("false");
  });

  it("keeps the stamped image version authoritative (APP_VERSION stays commented)", () => {
    expect(active["APP_VERSION"]).toBeUndefined();
    expect(active["GIT_COMMIT"]).toBeUndefined();
    expect(active["COMMIT_SHA"]).toBeUndefined();
  });
});
