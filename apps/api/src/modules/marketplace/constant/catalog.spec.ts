import { MARKETPLACE_AREAS, MARKETPLACE_KINDS } from "@pingo/shared-types";
import { CreateTagDTOSchema } from "@modules/contacts/application/dto/tag.dto";
import { MARKETPLACE_MODELS } from "./catalog";

/** The catalog is content: what the screens would refuse breaks here. */
describe("marketplace catalog", () => {
  it("has a stable key, a name and a description for each model", () => {
    const keys = MARKETPLACE_MODELS.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { key, kind, area, name, description } of MARKETPLACE_MODELS) {
      expect(key).toMatch(new RegExp(`^${kind}-[a-z0-9-]{1,60}$`));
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
    for (const { key, tags } of MARKETPLACE_MODELS) {
      for (const tag of tags)
        expect(CreateTagDTOSchema.safeParse(tag), key).toMatchObject({
          success: true,
          data: tag,
        });
      const labels = tags.map(({ label }) => label.toLowerCase());
      expect(new Set(labels).size, key).toBe(labels.length);
    }
  });

  it("gives a label one color in the whole catalog", () => {
    const colors = new Map<string, string>();
    for (const { key, tags } of MARKETPLACE_MODELS) {
      for (const { label, color } of tags) {
        const known = colors.get(label.toLowerCase()) ?? color;
        expect(color, `${label} in ${key}`).toBe(known);
        colors.set(label.toLowerCase(), color);
      }
    }
  });
});
