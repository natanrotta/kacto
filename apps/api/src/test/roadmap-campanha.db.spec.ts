import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";

import { AesGcmContentCipher } from "@core/provider/cipher/aes-gcm-content-cipher";
import { PrismaContactsRepository } from "@modules/contacts/infrastructure/repository/prisma-contacts.repository";
import { SendAccountEmailsUseCase } from "@modules/email-marketing/application/use-case/sends";
import type { CreateEmailCampaignData } from "@modules/email-marketing/domain/repository/email-campaigns-repository.interface";
import { FakeEmailCampaignProvider } from "@modules/email-marketing/test/fake-email-campaign-provider";
import { noTestDatabase } from "@test/database";
import { mockLoggerProvider } from "@test/mocks/providers.mock";
import { ContactsEmailAudience } from "@modules/email-marketing/infrastructure/provider/contacts-email-audience.provider";
import { HmacUnsubscribeLinks } from "@modules/email-marketing/infrastructure/provider/hmac-unsubscribe-links.provider";
import { PrismaEmailCampaignsRepository } from "@modules/email-marketing/infrastructure/repository/prisma-email-campaigns.repository";
import { PrismaEmailConnectionsRepository } from "@modules/email-marketing/infrastructure/repository/prisma-email-connections.repository";
import { PrismaEmailSendsRepository } from "@modules/email-marketing/infrastructure/repository/prisma-email-sends.repository";
import { PrismaEmailSuppressionsRepository } from "@modules/email-marketing/infrastructure/repository/prisma-email-suppressions.repository";
import { PrismaEmailTemplatesRepository } from "@modules/email-marketing/infrastructure/repository/prisma-email-templates.repository";

const copy = {
  format: "HTML" as const,
  text: null,
  subject: "Oi, tudo bem?",
  html: '<p>Oi</p><a href="https://example.invalid">Ir</a>',
};

describe.skipIf(noTestDatabase)("Prisma e-mail campaigns (Postgres)", () => {
  const cipher = new AesGcmContentCipher(randomBytes(32).toString("base64"));
  const campaigns = new PrismaEmailCampaignsRepository();

  const templates = new PrismaEmailTemplatesRepository();
  const connections = new PrismaEmailConnectionsRepository(cipher);
  let accountId: string;
  let otherId: string;
  let templateId: string;

  const contacts = async (count: number, email = true) => {
    const rows = [];
    for (let i = 0; i < count; i++) {
      rows.push(
        await prisma.contact.create({
          data: {
            account_id: accountId,
            source: "MANUAL",
            name: `Pessoa ${i + 1}`,
            email: email
              ? `p${i + 1}-${randomUUID().slice(0, 8)}@example.invalid`
              : null,
          },
        }),
      );
    }
    return rows.map((row) => ({ contactId: row.id, email: row.email ?? "" }));
  };

  const base = (
    overrides: Partial<CreateEmailCampaignData> = {},
  ): CreateEmailCampaignData => ({
    name: "Campanha",
    fromName: null,
    replyTo: null,
    templateId,
    status: "DRAFT",
    copy: null,
    scheduledAt: null,
    startedAt: null,
    recipients: [],
    ...overrides,
  });

  beforeEach(async () => {
    accountId = (await prisma.account.create({ data: { name: "campaigns" } }))
      .id;
    otherId = (await prisma.account.create({ data: { name: "other" } })).id;
    templateId = (await templates.create(accountId, { name: "T", ...copy })).id;
  });

  afterEach(async () => {
    if (!accountId || !otherId) return;
    await prisma.account.deleteMany({
      where: { id: { in: [accountId, otherId] } },
    });
  });

  it("checks pause, current address and retries after an ambiguous provider receipt", async () => {
    const recipients = await contacts(1);
    await campaigns.create(
      accountId,
      base({ status: "SENDING", copy, startedAt: new Date(), recipients }),
    );
    const sends = new PrismaEmailSendsRepository();
    const candidate = (await sends.claimableInternal(accountId, 1))[0]!;
    const where = { id: candidate.campaignId };
    await prisma.email_campaign.update({
      where,
      data: { status: "PAUSED", paused_reason: "DAILY_LIMIT" },
    });
    expect(await sends.admitInternal(accountId, candidate)).toBeNull();
    await prisma.email_campaign.update({
      where,
      data: { status: "SENDING", paused_reason: null },
    });
    const change = (email: string) =>
      prisma.contact.update({
        where: { id: candidate.contactId },
        data: { email },
      });
    await change("new@example.invalid");
    expect(await sends.admitInternal(accountId, candidate)).toMatchObject({
      email: "new@example.invalid",
    });
    const retry = (await sends.claimableInternal(accountId, 1))[0]!;
    expect(retry.id).toBe(candidate.id);
    await change("other@example.invalid");
    expect(await sends.admitInternal(accountId, retry)).toBeNull();
    expect(
      await prisma.email_campaign_recipient.findUnique({
        where: { id: candidate.id },
      }),
    ).toMatchObject({
      status: "FAILED",
      error: "unconfirmed_address_changed",
      email: "new@example.invalid",
    });
  });

  it("supressão entre dois destinatários", async () => {
    await connections.save(accountId, {
      apiKey: "lab_example_fake_01",
      fromName: "LAB",
      fromEmail: "a@example.invalid",
      replyTo: null,
      domain: "example.invalid",
      providerDomainId: "d1",
      planDailyLimit: 30,
    });
    const [kept, suppressed] = await contacts(2);
    await campaigns.create(
      accountId,
      base({
        status: "SENDING",
        copy,
        startedAt: new Date(),
        recipients: [kept!, suppressed!],
      }),
    );
    const suppressions = new PrismaEmailSuppressionsRepository();
    const provider = new FakeEmailCampaignProvider();
    provider.account = { ...provider.account, sentToday: 0, dailyLimit: 30 };

    const send = provider.send.bind(provider);
    let blocked = "";
    provider.send = async (key, email) => {
      if (!blocked) {
        blocked = email.to === kept!.email ? suppressed!.email : kept!.email;
        await suppressions.suppressInternal(
          accountId,
          blocked,
          "unsubscribed",
          null,
        );
      }
      return send(key, email);
    };
    await new SendAccountEmailsUseCase(
      new PrismaEmailSendsRepository(),
      connections,
      provider,
      new ContactsEmailAudience(new PrismaContactsRepository(), suppressions),
      new HmacUnsubscribeLinks(["test-only"], "https://api.example.invalid"),
      mockLoggerProvider(),
    ).execute(accountId);

    expect(provider.sent).toHaveLength(1);
    expect(provider.sent[0]?.email.to).not.toBe(blocked);
    expect(
      await prisma.email_campaign_recipient.count({
        where: {
          account_id: accountId,
          status: "SKIPPED",
          error: "unsubscribed",
        },
      }),
    ).toBe(1);
  });
});
