import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { PAGE_MEDIA_TYPE } from "@kacto/shared-types";
import type { startTraffic } from "./traffic";

export async function rollout(
  traffic: Awaited<ReturnType<typeof startTraffic>>,
  board: { path: string; body: object },
) {
  const cwd = process.env["PREVIOUS_API_DIR"];
  assert(cwd);
  const child = fork("previous-server.cjs", [], {
    cwd,
    execArgv: ["--import", "tsx"],
  });
  try {
    const previous = await new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Previous API timeout")),
        30000,
      );
      child.once("message", (port) => {
        clearTimeout(timeout);
        resolve(Number(port));
      });
      child.once("exit", () => {
        clearTimeout(timeout);
        reject(new Error("Previous API stopped"));
      });
    });
    assert(Number.isInteger(previous) && previous > 1024 && previous <= 65535);
    const legacy = "application/json";
    const endpoints = [
      { ...board, key: "deals" },
      { path: "/chats/list", body: { limit: 20 }, key: "chats" },
    ];
    const expected = new Map<string, string[]>();
    const ids = (items: { id: string }[]) => items.map((i) => i.id);
    const navigation = async (port?: number) => {
      const result = await traffic.measure(
        "GET",
        "/pipeline/groups",
        undefined,
        legacy,
        port,
      );
      return ids(
        (result.data as { pipelines: { id: string }[] }[]).flatMap(
          (g) => g.pipelines,
        ),
      );
    };
    const original = await navigation(previous);
    assert.equal(original.length, 101);
    assert.deepEqual(await navigation(), original);
    const ordered: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 6; page++) {
      const url =
        "/pipeline/groups" +
        (cursor ? "?cursor=" + encodeURIComponent(cursor) : "");
      const response = await traffic.measure(
        "GET",
        url,
        undefined,
        PAGE_MEDIA_TYPE,
      );
      const data = response.data as {
        items: { pipelines: { id: string }[] }[];
        meta: { nextCursor: string | null };
      };
      ordered.push(...ids(data.items.flatMap((g) => g.pipelines)));
      cursor = data.meta.nextCursor;
      assert.equal(!!cursor, page < 5);
    }
    assert.deepEqual(ordered, original);
    let baseline = 0;
    for (const share of [0, 10, 50, 100, 0]) {
      const times: number[] = [];
      for (let i = 0; i < 20; i++) {
        const current = (i * 7) % 20 < share / 5;
        for (const { path, key, body } of endpoints) {
          const response = await traffic.measure(
            "POST",
            path,
            body,
            current ? PAGE_MEDIA_TYPE : legacy,
            current ? undefined : previous,
          );
          const data = response.data as Record<string, { id: string }[]>;
          const actual = ids(data[current ? "items" : key]!);
          assert.equal(actual.length, 20);
          if (!expected.has(key)) expected.set(key, actual);
          assert.deepEqual(actual, expected.get(key));
          times.push(response.ms);
        }
      }
      const writer = share === 100 ? undefined : previous;
      const name = "Trial " + share;
      await traffic.measure("PUT", "/auth/profile", { name }, legacy, writer);
      const me = await traffic.measure(
        "GET",
        "/auth/me",
        undefined,
        legacy,
        writer ? undefined : previous,
      );
      assert(
        JSON.stringify(me.data).includes(JSON.stringify(name)),
        "profile not shared",
      );
      times.sort((a, b) => a - b);
      const p95 = Math.ceil(times[37]!);
      baseline ||= p95;
      assert(p95 <= Math.max(100, 2 * baseline), "local latency regression");
      process.stdout.write(
        JSON.stringify({
          share,
          requests: times.length,
          p95,
        }) + "\n",
      );
    }
    assert.deepEqual(await navigation(previous), original);
  } finally {
    child.kill();
  }
}
