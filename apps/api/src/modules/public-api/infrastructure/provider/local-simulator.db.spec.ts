import { randomUUID } from "node:crypto";
import { env } from "@core/config";
import { prisma } from "@core/database/prisma/prisma-client";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { localSimulatorTools, simulateChat } from "./local-simulator";

describe.skipIf(noTestDatabase)("local chat simulator (Postgres)", () => {
  let device: SeededDevice;
  let chatId: string;
  let reply: {
    workId: string;
    agentId: string;
    accountId: string;
    text: string;
  };
  const original = {
    NODE_ENV: env.NODE_ENV,
    DEV_SIMULATOR_DEVICE_ID: env.DEV_SIMULATOR_DEVICE_ID,
  };
  beforeEach(async () => {
    device = await seedDevice();
    const { accountId, deviceId } = device;
    Object.assign(env, {
      NODE_ENV: "local",
      DEV_SIMULATOR_DEVICE_ID: deviceId,
    });
    const { id: agentId } = await prisma.agent.create({
      data: {
        account_id: accountId,
        key: randomUUID(),
        name: "Test",
        color: 1,
        source: "MCP",
      },
    });
    chatId = (
      await addWhatsAppChat(device, "9990000000001@lid", {
        assignee_agent_id: agentId,
      })
    ).id;
    const { id: workId } = await prisma.agent_work.create({
      data: {
        account_id: accountId,
        agent_id: agentId,
        subject_type: "chat",
        subject_id: chatId,
        status: "delivered",
        event_count: 1,
        event_types: ["chat.message_received"],
        due_at: new Date(),
        via: "webhook",
        sent_at: new Date(),
        expires_at: new Date(Date.now() + 600000),
        delivered_at: new Date(),
      },
    });
    reply = { accountId, agentId, workId, text: "resposta" };
  });
  afterEach(async () => {
    Object.assign(env, original);
    await device.remove();
  });
  it("offers no tool by default and refuses an unconfigured or previously paired device", async () => {
    expect(localSimulatorTools().map((tool) => tool.name)).toEqual([
      "work_simulate_reply",
    ]);
    env.DEV_SIMULATOR_DEVICE_ID = undefined;
    expect(localSimulatorTools()).toEqual([]);
    await expect(simulateChat(reply)).rejects.toMatchObject({
      statusCode: 400,
    });
    env.DEV_SIMULATOR_DEVICE_ID = device.deviceId;
    await prisma.device_whatsapp.update({
      where: { device_id: device.deviceId },
      data: { last_connected_at: new Date() },
    });
    await expect(simulateChat({ chatId, text: "test" })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(simulateChat(reply)).rejects.toMatchObject({
      statusCode: 400,
    });
  });
  it("rejects another account, a different agent and finished work", async () => {
    await expect(
      simulateChat({ ...reply, accountId: randomUUID() }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      simulateChat({ ...reply, agentId: randomUUID() }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await prisma.agent_work.update({
      where: { id: reply.workId },
      data: { status: "done", finished_at: new Date() },
    });
    await expect(simulateChat(reply)).rejects.toMatchObject({
      statusCode: 400,
    });
  });
  it("records an inbound and only one simulated answer for two simultaneous requests", async () => {
    await simulateChat({ chatId, text: "teste" });
    const [a, b] = await Promise.all([
      simulateChat(reply),
      simulateChat(reply),
    ]);
    expect(a.messageId).toEqual(b.messageId);
    expect(a.repeated).not.toBe(b.repeated);
    const messages = await prisma.message.findMany({
      where: { chat_id: chatId },
      orderBy: { occurred_at: "asc" },
    });
    expect(messages).toHaveLength(2);
    expect(messages[0]?.type).toBe("INBOUND");
    expect(messages[1]).toMatchObject({
      type: "OUTBOUND",
      source: "mcp",
      status: null,
      sent_by_agent_id: reply.agentId,
      content: JSON.stringify({ text: "[Simulação] resposta" }),
    });
    const chat = await prisma.chat.findUniqueOrThrow({ where: { id: chatId } });
    expect(chat.last_inbound_at).toEqual(messages[0]?.occurred_at);
    expect(chat.last_message_at).toEqual(messages[1]?.occurred_at);
    expect(chat.waiting_since).toBeNull();
  });
});
