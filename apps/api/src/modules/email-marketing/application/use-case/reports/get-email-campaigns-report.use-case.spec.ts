import { availableCapacity } from "@test/work-capacity";
import {
  ACCOUNT,
  emailCampaignWorld,
} from "@modules/email-marketing/test/email-campaign-world";
import type { RecipientRow } from "@modules/email-marketing/test/in-memory-email-campaigns.repository";
import {
  EMAIL_REPORT_MAX_CAMPAIGNS,
  GetEmailCampaignsReportUseCase,
} from "./get-email-campaigns-report.use-case";

const day = (n: number) => new Date(Date.UTC(2026, 2, n, 12));
const period = { from: day(1), to: day(31) };

const setup = () => {
  const world = emailCampaignWorld();
  /** What happened to the recipients of a campaign, in their order. */
  const happened = (campaignId: string, changes: Partial<RecipientRow>[]) => {
    const recipients = [...world.campaigns.recipients.values()].filter(
      (recipient) => recipient.campaignId === campaignId,
    );
    changes.forEach((change, index) =>
      Object.assign(recipients[index]!, change),
    );
  };
  return {
    ...world,
    happened,
    sut: new GetEmailCampaignsReportUseCase(availableCapacity, world.campaigns),
  };
};

describe("GetEmailCampaignsReportUseCase", () => {
  it("sums the results of the campaigns that started in the period", async () => {
    const { sut, audience, campaign, happened } = setup();
    audience.add(4);
    const first = await campaign({ name: "Primeira", action: "start" }, day(5));
    const second = await campaign({ name: "Segunda", action: "start" }, day(9));
    await campaign({ name: "Rascunho" });
    await campaign({ name: "Antes", action: "start" }, day(-9));
    await campaign({ name: "Depois", action: "start" }, day(31));
    const at = day(6);
    happened(first.id, [
      { status: "DELIVERED", sentAt: at, deliveredAt: at, openedAt: at },
      {
        status: "DELIVERED",
        sentAt: at,
        deliveredAt: at,
        openedAt: at,
        clickedAt: at,
      },
      { status: "BOUNCED", sentAt: at },
      { status: "FAILED" },
    ]);
    happened(second.id, [
      { status: "DELIVERED", sentAt: at, deliveredAt: at },
      { status: "COMPLAINED", sentAt: at, deliveredAt: at },
      { status: "SENT", sentAt: at, unsubscribedAt: at },
      { status: "SKIPPED" },
    ]);

    const report = await sut.execute(ACCOUNT, period);

    expect(report).toMatchObject({
      from: period.from.toISOString(),
      to: period.to.toISOString(),
      campaigns: 2,
      hasMore: false,
      totals: {
        audience: 8,
        sent: 6,
        delivered: 4,
        opened: 2,
        clicked: 1,
        bounced: 1,
        complained: 1,
        failed: 1,
        suppressed: 0,
        unsubscribed: 1,
        skipped: 1,
        rates: {
          delivered: 4 / 6,
          opened: 0.5,
          clicked: 0.25,
          clickedOfOpened: 0.5,
        },
      },
    });
    expect(report.results.map(({ name }) => name)).toEqual([
      "Segunda",
      "Primeira",
    ]);
    expect(report.results[1]).toEqual({
      id: first.id,
      name: "Primeira",
      subject: first.subject,
      format: "HTML",
      status: "SENDING",
      startedAt: day(5).toISOString(),
      completedAt: null,
      audience: 4,
      sent: 3,
      delivered: 2,
      opened: 2,
      clicked: 1,
      bounced: 1,
      complained: 0,
      failed: 1,
      suppressed: 0,
      unsubscribed: 0,
      skipped: 0,
      rates: {
        delivered: 2 / 3,
        opened: 1,
        clicked: 0.5,
        clickedOfOpened: 0.5,
      },
    });
  });

  it("answers with zeros and no rate when no campaign started", async () => {
    const { sut } = setup();

    const report = await sut.execute(ACCOUNT, period);

    expect(report).toMatchObject({ campaigns: 0, hasMore: false, results: [] });
    expect(report.totals).toMatchObject({
      sent: 0,
      rates: {
        delivered: null,
        opened: null,
        clicked: null,
        clickedOfOpened: null,
      },
    });
  });

  it("leaves the campaigns in raw text out of what they do not measure", async () => {
    const { sut, audience, campaign, happened, templates } = setup();
    audience.add(2);
    const html = await campaign({ name: "HTML", action: "start" }, day(5));
    const template = templates.seed({
      accountId: ACCOUNT,
      format: "TEXT",
      html: null,
      text: "Oi",
    });
    const text = await campaign(
      { name: "Texto", action: "start", templateId: template.id },
      day(6),
    );
    const at = day(7);
    const delivered = { status: "DELIVERED", sentAt: at, deliveredAt: at };
    happened(html.id, [
      { ...delivered, openedAt: at, clickedAt: at },
      delivered,
    ] as Partial<RecipientRow>[]);
    happened(text.id, [delivered, delivered] as Partial<RecipientRow>[]);

    const before = await sut.execute(ACCOUNT, period);
    expect(before.totals).toMatchObject({
      sent: 4,
      delivered: 4,
      opened: 1,
      clicked: 1,
      rates: { delivered: 1, opened: 0.5, clicked: 0.5, clickedOfOpened: 1 },
    });
    expect(before.results[0]).toMatchObject({
      name: "Texto",
      format: "TEXT",
      opened: null,
      clicked: null,
      rates: { opened: null, clicked: null, clickedOfOpened: null },
    });

    // Once one is told, it is the campaign's own: the totals stay the same.
    happened(text.id, [{ clickedAt: at }]);
    const after = await sut.execute(ACCOUNT, period);
    expect(after.totals).toEqual(before.totals);
    expect(after.results[0]).toMatchObject({
      opened: null,
      clicked: 1,
      rates: { opened: null, clicked: 0.5, clickedOfOpened: null },
    });
  });

  it("has no open count when every campaign is in raw text", async () => {
    const { sut, audience, campaign, templates } = setup();
    audience.add(1);
    const template = templates.seed({
      accountId: ACCOUNT,
      format: "TEXT",
      html: null,
      text: "Oi",
    });
    await campaign({ action: "start", templateId: template.id }, day(5));

    expect((await sut.execute(ACCOUNT, period)).totals).toMatchObject({
      audience: 1,
      opened: null,
      clicked: null,
      rates: { opened: null, clicked: null, clickedOfOpened: null },
    });
  });

  it("never reads another account's campaigns", async () => {
    const { sut, campaigns, template } = setup();
    await campaigns.create("account-2", {
      name: "Outra conta",
      templateId: template.id,
      fromName: null,
      replyTo: null,
      status: "SENDING",
      copy: null,
      scheduledAt: null,
      startedAt: day(5),
      recipients: [],
    });

    expect((await sut.execute(ACCOUNT, period)).campaigns).toBe(0);
  });

  it("reads a bounded number of campaigns and says there are more", async () => {
    const { sut, campaigns, template } = setup();
    for (let i = 0; i <= EMAIL_REPORT_MAX_CAMPAIGNS; i++) {
      await campaigns.create(ACCOUNT, {
        name: `Campanha ${i}`,
        templateId: template.id,
        fromName: null,
        replyTo: null,
        status: "SENDING",
        copy: null,
        scheduledAt: null,
        startedAt: day(5),
        recipients: [],
      });
    }

    const report = await sut.execute(ACCOUNT, period);

    expect(report.campaigns).toBe(EMAIL_REPORT_MAX_CAMPAIGNS);
    expect(report.hasMore).toBe(true);
    expect(report.totalsScope).toBe("page");
    const next = await sut.execute(ACCOUNT, {
      ...period,
      cursor: report.nextCursor!,
    });
    expect(next).toMatchObject({
      campaigns: 1,
      hasMore: false,
      nextCursor: null,
      totalsScope: "page",
    });
    expect(
      new Set([...report.results, ...next.results].map((c) => c.id)).size,
    ).toBe(EMAIL_REPORT_MAX_CAMPAIGNS + 1);
    await expect(
      sut.execute(ACCOUNT, {
        ...period,
        to: day(20),
        cursor: report.nextCursor!,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
