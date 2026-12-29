import {
  agentBatches,
  agentPage,
} from "../../application/service/agent-catalog";
import { randomUUID } from "node:crypto";
import {
  DEFAULT_AGENT_HEARS,
  MAX_AGENT_INSTRUCTIONS,
  MAX_AGENTS_PER_ACCOUNT,
  type PlatformFeature,
} from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase } from "@test/database";
import { PrismaAgentsRepository } from "./prisma-agents.repository";

describe.skipIf(noTestDatabase)(
  "the queue settings of an agent (Postgres)",
  () => {
    const agents = new PrismaAgentsRepository();
    let accountId: string;

    const create = (data: object = {}) =>
      agents.create({
        accountId,
        key: randomUUID(),
        name: "SDR",
        color: 1,
        active: true,
        source: "dashboard",
        policy: {},
        responseWebhookUrl: null,
        ...data,
      });
    const read = async (id: string) => (await agents.findById(accountId, id))!;
    const row = (id: string) =>
      prisma.agent.findUniqueOrThrow({ where: { id } });

    beforeEach(async () => {
      const account = await prisma.account.create({
        data: { name: "db spec" },
      });
      accountId = account.id;
    });
    afterEach(() => prisma.account.delete({ where: { id: accountId } }));

    it("does not drop legacy agents after the quota, including tied timestamps", async () => {
      const at = new Date();
      await prisma.agent.createMany({
        data: Array.from({ length: 51 }, () => ({
          account_id: accountId,
          key: randomUUID(),
          name: "Agent",
          source: "DASHBOARD" as const,
          created_at: at,
        })),
      });
      const ids: string[] = [];
      for await (const batch of agentBatches((window) =>
        agents.choices(accountId, window),
      ))
        ids.push(...batch.map((a) => a.id));
      expect(new Set(ids).size).toBe(51);
      const page = await agentPage(agents, accountId, {});
      expect(page.items.map((a) => a.id)).toEqual(ids.slice(0, 20));
      await prisma.agent.delete({ where: { id: ids[19]! } });
      expect(
        (
          await agentPage(agents, accountId, { cursor: page.meta.nextCursor! })
        ).items.map((a) => a.id),
      ).toEqual(ids.slice(20, 40));
    });

    it("serializes concurrent claims for the last available agent", async () => {
      await prisma.agent.createMany({
        data: Array.from({ length: MAX_AGENTS_PER_ACCOUNT - 1 }, () => ({
          account_id: accountId,
          key: randomUUID(),
          name: "Agent",
          source: "DASHBOARD" as const,
        })),
      });
      const results = await Promise.allSettled([create(), create()]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(results.find((r) => r.status === "rejected")).toMatchObject({
        reason: { code: "AGENT_LIMIT_REACHED" },
      });
      expect(await agents.count(accountId)).toBe(MAX_AGENTS_PER_ACCOUNT);
    });

    it("one that is not told what to hear hears the answers to its requests", async () => {
      const { id } = await create();
      expect((await read(id)).toJSON()).toMatchObject({
        hears: DEFAULT_AGENT_HEARS,
        reach: { unassigned: false, pipelineIds: [], deviceIds: [] },
        queuePaused: null,
        confirmsDone: false,
      });
      const reach = { unassigned: true, pipelineIds: ["p"], deviceIds: ["d"] };
      const chosen = await create({
        hears: { "deal.won": true },
        reach,
        confirmsDone: true,
      });
      expect((await read(chosen.id)).toJSON()).toMatchObject({
        hears: { "deal.won": true },
        reach,
        confirmsDone: true,
      });
    });

    it("keeps how an agent should work, and clears it", async () => {
      const { id } = await create();
      expect((await read(id)).instructions).toBeNull();

      const text = "You are the front desk.\n\n1. Ask the name. 👋";
      await agents.update(accountId, id, { instructions: text });
      await agents.update(accountId, id, { name: "Front desk" });
      expect((await read(id)).instructions).toBe(text);
      await agents.update(accountId, id, { instructions: null });
      expect((await read(id)).instructions).toBeNull();

      const born = await create({ instructions: text });
      expect((await read(born.id)).instructions).toBe(text);
      await agents.softDelete(accountId, born.id);
      expect((await row(born.id)).instructions).toBeNull();
    });

    it("refuses instructions that are blank or too long", async () => {
      const { id } = await create();
      const save = (instructions: string) =>
        prisma.agent.update({ where: { id }, data: { instructions } });

      await save("á".repeat(MAX_AGENT_INSTRUCTIONS));
      for (const text of ["", " \n ", "a".repeat(MAX_AGENT_INSTRUCTIONS + 1)])
        await expect(save(text)).rejects.toThrow(/agent_instructions_chk/);
    });

    it("resumed or turned on, it hears only from then", async () => {
      const { id } = await create();
      const old = new Date("2026-01-01T00:00:00Z");
      for (const [stop, start] of [
        [{ queuePaused: true }, { queuePaused: false }],
        [{ active: false }, { active: true }],
      ]) {
        await prisma.agent.update({
          where: { id },
          data: { hears_since: old },
        });
        await agents.update(accountId, id, stop!);
        expect((await read(id)).takesWork).toBe(false);
        // Said again, it was going already: it misses nothing.
        await agents.update(accountId, id, start!);
        const since = (await row(id)).hears_since;
        expect(since.getTime()).toBeGreaterThan(Date.now() - 60_000);
        await agents.update(accountId, id, start!);
        expect((await row(id)).hears_since).toEqual(since);
      }
    });

    it("takes works while it is on, in an account with the modules", async () => {
      const { id } = await create();
      const taking = async (...modules: PlatformFeature[]) =>
        (await agents.listTakingWorkInternal([accountId], modules)).map(
          (agent) => agent.id,
        );
      await prisma.account_feature.createMany({
        data: [{ account_id: accountId, key: "MCP" }],
        skipDuplicates: true,
      });
      await prisma.account_feature.deleteMany({
        where: { account_id: accountId, key: "AI_ACTIONS" },
      });
      expect(await taking("MCP")).toEqual([id]);
      expect(await taking("MCP", "AI_ACTIONS")).toEqual([]);
      expect(await agents.listTakingWorkInternal([], ["MCP"])).toEqual([]);

      await prisma.agent.update({ where: { id }, data: { active: false } });
      expect(await taking("MCP")).toEqual([]);
    });

    it("only what fails in a row pauses it, once, and a person's pause stays theirs", async () => {
      const { id } = await create();
      const dead = (gone = false) =>
        agents.recordDead(accountId, id, { gone, max: 2 });
      expect(await dead()).toBeNull();
      await agents.recordAccepted(accountId, id);
      expect(await dead()).toBeNull();
      expect(await dead()).toBe("failures");
      expect(await dead(true)).toBeNull();
      expect((await read(id)).toJSON().queuePaused?.reason).toBe("failures");

      // Resumed, the count starts over.
      await agents.update(accountId, id, { queuePaused: false });
      expect(await dead()).toBeNull();
      await agents.update(accountId, id, { queuePaused: true });
      expect(await dead(true)).toBeNull();
      expect((await read(id)).toJSON().queuePaused?.reason).toBe("manual");
    });

    it("one can be born with its queue paused, by a person", async () => {
      const { id } = await create({ queuePaused: true });
      const born = await read(id);
      expect(born.takesWork).toBe(false);
      expect(born.toJSON().queuePaused).toEqual({
        at: expect.any(String),
        reason: "manual",
      });
      await agents.update(accountId, id, { queuePaused: false });
      expect((await read(id)).takesWork).toBe(true);
    });

    it("only one tells of a loop, and only the ADMINs hear", async () => {
      const { id } = await create();
      const claim = async (before: Date) =>
        (await agents.claimLoopNotices(before))
          .filter((agent) => agent.accountId === accountId)
          .map((agent) => agent.id);
      const before = new Date(Date.now() - 1000);
      expect(await claim(before)).toEqual([]);
      await prisma.agent_work.create({
        data: {
          account_id: accountId,
          agent_id: id,
          subject_type: "deal",
          subject_id: randomUUID(),
          status: "held",
          event_count: 1,
          due_at: new Date(Date.now() - 1000),
        },
      });
      // The brake let go of it: it only waits for the agent.
      expect(await claim(before)).toEqual([]);
      await prisma.agent_work.updateMany({
        where: { agent_id: id },
        data: { due_at: new Date(Date.now() + 60_000) },
      });
      const claims = await Promise.all([1, 2, 3].map(() => claim(before)));
      expect(claims.flat()).toEqual([id]);
      expect(await claim(new Date(Date.now() + 1000))).toEqual([id]);

      for (const role of ["ADMIN", "USER"] as const) {
        await prisma.user.create({
          data: {
            account_id: accountId,
            memberships: { create: { account_id: accountId, role } },
            name: role,
            email: `${randomUUID()}@db.spec`,
          },
        });
      }
      expect(
        (await agents.listAdmins(accountId)).map(({ name }) => name),
      ).toEqual(["ADMIN"]);
    });
  },
);
