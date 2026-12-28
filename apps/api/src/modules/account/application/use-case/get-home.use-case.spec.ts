import type { WorkCapacity } from "@shared/provider/work-capacity";
import { GetHomeUseCase } from "./get-home.use-case";

const period = {
  now: new Date("2026-06-10T05:00:00Z"),
  from: new Date("2026-05-01T03:00Z"),
  to: new Date("2026-05-02T09:00Z"),
  timeZone: "America/Sao_Paulo",
  days: ["2026-05-01", "2026-05-02"],
};

const makeHome = () => {
  const capacity: WorkCapacity = { run: (_id, _kind, read) => read() };
  const home = {
    period: vi.fn().mockResolvedValue(period),
    contacts: vi.fn().mockResolvedValue({ total: 8, created: [2, 0] }),
    pipeline: vi.fn().mockResolvedValue({ open: 4, won: [] }),
    ai: vi.fn().mockResolvedValue({ agents: [], pending: [] }),
    campaigns: vi.fn().mockResolvedValue({ total: 0, upcoming: [] }),
    email: vi.fn().mockResolvedValue([{ sent: 4, delivered: 3, opened: 1 }]),
    devices: vi.fn().mockResolvedValue({ total: 2, connected: 1 }),
    approvedTemplates: vi.fn().mockResolvedValue(0),
  };
  const conversations = {
    dailyActivity: vi.fn().mockResolvedValue([
      { day: period.days[0], deviceId: "a", inbound: 4, outbound: 1 },
      { day: period.days[0], deviceId: "b", inbound: 2, outbound: 3 },
    ]),
  };
  return {
    home,
    conversations,
    read: new GetHomeUseCase(capacity, home, conversations),
  };
};

describe("GetHomeUseCase", () => {
  it("adds up only permitted channels, fills quiet days and skips unauthorized reads", async () => {
    const { home, conversations, read } = makeHome();
    expect(
      await read.execute("account", ["INBOX", "WHATSAPP_QR"], period.timeZone),
    ).toEqual({
      days: period.days,
      messages: [
        { received: 6, sent: 4 },
        { received: 0, sent: 0 },
      ],
    });
    expect(home.period).toHaveBeenCalledWith(
      period.timeZone,
      expect.any(Date),
      {},
    );
    expect(conversations.dailyActivity).toHaveBeenCalledWith(
      "account",
      expect.objectContaining({
        from: period.from,
        to: period.to,
        timeZone: period.timeZone,
        types: ["WHATSAPP"],
      }),
    );
    expect(home.devices).not.toHaveBeenCalled();
    expect(home.contacts).not.toHaveBeenCalled();
    expect(home.pipeline).not.toHaveBeenCalled();
    expect(home.email).not.toHaveBeenCalled();
    expect(home.ai).not.toHaveBeenCalled();
    expect(home.campaigns).not.toHaveBeenCalled();
    expect(home.approvedTemplates).not.toHaveBeenCalled();
  });

  it("keeps zeroes and scopes each metric to the active account", async () => {
    const { home, conversations, read } = makeHome();
    const result = await read.execute(
      "account",
      [
        "DEVICES",
        "CONTACTS",
        "PIPELINE",
        "EMAIL_MARKETING",
        "AI_ACTIONS",
        "WHATSAPP_OFFICIAL",
        "TEMPLATES",
      ],
      period.timeZone,
    );
    expect(result).toEqual({
      days: period.days,
      contacts: { total: 8, created: [2, 0] },
      pipeline: { open: 4, won: [] },
      campaigns: { total: 0, upcoming: [] },
      ai: { agents: [], pending: [] },
      email: [{ sent: 4, delivered: 3, opened: 1 }],
      devices: { total: 2, connected: 1 },
      approvedTemplates: 0,
    });
    expect(home.devices).toHaveBeenCalledWith("account", ["WHATSAPP_OFFICIAL"]);
    expect(home.approvedTemplates).toHaveBeenCalledWith("account");
    expect(home.campaigns).toHaveBeenCalledWith("account", period.now);
    expect(home.pipeline).toHaveBeenCalledWith("account", period, {});
    expect(home.ai).toHaveBeenCalledWith("account", period, undefined);
    for (const method of [home.contacts, home.email])
      expect(method).toHaveBeenCalledWith("account", period);
    expect(conversations.dailyActivity).not.toHaveBeenCalled();
  });

  it("cannot read templates without the official channel", async () => {
    const { home, read } = makeHome();
    expect(
      await read.execute("account", ["TEMPLATES"], period.timeZone),
    ).toEqual({ days: period.days });
    expect(home.approvedTemplates).not.toHaveBeenCalled();
  });
});
