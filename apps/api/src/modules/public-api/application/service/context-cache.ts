import { createHash } from "node:crypto";
import type { ICacheProvider } from "@shared/provider/cache-provider.interface";
import { withCache } from "@shared/util/with-cache";

// These identifiers only compare projections. They never authorize a request.
export const fingerprint = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 24);

const limits = {
  transcript: { idle: 900, maximum: 3600 },
  fields: { idle: 1800, maximum: 7200 },
};

interface Entry<T> {
  data: T;
  born: number;
}

// The dependency revision is part of the key. Late fills cannot replace a
// newer revision, even when commits arrive out of order on different workers.
export async function cachedBlock<T>(
  cache: ICacheProvider,
  kind: keyof typeof limits,
  scope: unknown,
  load: () => Promise<T>,
  validate: () => Promise<void>,
): Promise<T> {
  const { idle, maximum } = limits[kind];
  const key = `ctx:v1:${kind}:${fingerprint(scope)}`;
  const now = () => Math.floor(Date.now() / 1000);
  const entry = await withCache<Entry<T>>(
    cache,
    key,
    idle,
    async () => {
      const data = await load();
      await validate();
      const born = now();
      return { data, born };
    },
    {
      serialize: (v) => v,
      deserialize(raw) {
        const v = raw as Entry<T>;
        if (
          !Array.isArray(v?.data) ||
          !Number.isSafeInteger(v.born) ||
          now() >= v.born + maximum
        )
          throw new Error("Expired context");
        return v;
      },
    },
  );
  if (!entry) throw new Error("Missing context block");
  const ttl = Math.min(idle, entry.born + maximum - now());
  if (cache.renewIfUnchanged && ttl > 0 && now() > entry.born) {
    await cache
      .renewIfUnchanged(key, JSON.stringify(entry), ttl)
      .catch(() => {});
  }
  return entry.data;
}

// Read revisioned entries together before loading misses. Revisions are
// immutable keys. One confirmation covers the whole database snapshot.
export async function cachedFieldSets<T extends { templateId: string }>(
  cache: ICacheProvider,
  scope: unknown,
  templates: { id: string }[],
  load: (ids: string[]) => Promise<T[]>,
  validate: () => Promise<void>,
) {
  const { idle, maximum } = limits.fields;
  const now = Math.floor(Date.now() / 1000);
  const slots = await Promise.all(
    templates.map(async (template) => {
      const key = "ctx:v2:fields:" + fingerprint([scope, template]);
      const hit = await cache.get<Entry<T[]>>(key).catch(() => null);
      if (
        hit &&
        Number.isSafeInteger(hit.born) &&
        hit.born <= now &&
        now < hit.born + maximum &&
        Array.isArray(hit.data) &&
        hit.data.every((v) => v?.templateId === template.id)
      ) {
        if (cache.renewIfUnchanged && now > hit.born)
          await cache
            .renewIfUnchanged(
              key,
              JSON.stringify(hit),
              Math.min(idle, hit.born + maximum - now),
            )
            .catch(() => {});
        return { key, id: template.id, data: hit.data };
      }
      return { key, id: template.id, data: null as T[] | null };
    }),
  );
  const missing = slots.filter((s) => !s.data);
  if (missing.length) {
    const all = await load(missing.map((s) => s.id));
    await validate();
    await Promise.all(
      missing.map(async (slot) => {
        slot.data = all.filter((v) => v.templateId === slot.id);
        const value = JSON.stringify({ born: now, data: slot.data });
        if (Buffer.byteLength(value) <= 256 * 1024)
          await cache.set(slot.key, value, idle).catch(() => {});
      }),
    );
  }
  return slots.flatMap((slot) => slot.data ?? []);
}
