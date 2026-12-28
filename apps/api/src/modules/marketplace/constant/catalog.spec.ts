import {
  MARKETPLACE_AREAS,
  MARKETPLACE_KINDS,
  type MarketplaceKind,
} from "@pingo/shared-types";
import { CreateTagDTOSchema } from "@modules/contacts/application/dto/tag.dto";
import { CreateLostReasonDTOSchema } from "@modules/pipeline/application/dto/lost-reason.dto";
import { CreatePipelineDTOSchema } from "@modules/pipeline/application/dto/pipeline.dto";
import { SavePipelineStagesDTOSchema } from "@modules/pipeline/application/dto/pipeline-stages.dto";
import { MARKETPLACE_MODELS } from "./catalog";

const KEY_PREFIX: Record<MarketplaceKind, string> = {
  pipeline: "pipeline",
  lostReasons: "reasons",
  tags: "tags",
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
    expect([count("pipeline"), count("lostReasons"), count("tags")]).toEqual([
      51, 8, 26,
    ]);
    for (const { key, kind, stages, lostReasons, tags } of MARKETPLACE_MODELS) {
      expect(stages !== undefined, key).toBe(kind === "pipeline");
      expect((lostReasons?.length ?? 0) > 0, key).toBe(kind !== "tags");
      expect((tags?.length ?? 0) > 0, key).toBe(kind === "tags");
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
