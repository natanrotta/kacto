import type { ContactIdentitiesDTO } from "@kacto/shared-types";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { InMemoryContactsRepository } from "@modules/contacts/test/in-memory-contacts.repository";
import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { ErrorCodes } from "@shared/error/error-codes";
import { GetContactIdentitiesUseCase } from "./get-contact-identities.use-case";

const since = "2026-12-01T10:00:00.000Z";
const KNOWN: ContactIdentitiesDTO = {
  marketingStoppedAt: null,
  identities: [
    { id: "i1", channel: "WHATSAPP", type: "lid", value: "99", since },
    { id: "i2", channel: "INSTAGRAM", type: "igsid", value: "17", since },
  ],
  merges: [
    {
      id: "m1",
      kind: "merge",
      channel: "INSTAGRAM",
      fromContactId: "old",
      at: since,
      chats: 2,
    },
  ],
};

describe("GetContactIdentitiesUseCase", () => {
  const contacts = new InMemoryContactsRepository(new InMemoryTagsRepository());
  const sut = new GetContactIdentitiesUseCase(contacts);
  let contactId: string;

  beforeAll(async () => {
    ({ id: contactId } = await contacts.create({
      accountId: "a",
      name: "Ana",
      nameSource: "USER",
      email: "ana@example.com",
      phone: null,
      tagIds: [],
      source: "MANUAL",
      origin: SYSTEM_ORIGIN,
    }));
    contacts.identities.set(contactId, KNOWN);
  });

  it("says only what the reader's channels know", async () => {
    await expect(
      sut.execute({
        accountId: "a",
        contactId,
        channels: ["WHATSAPP", "INSTAGRAM"],
      }),
    ).resolves.toEqual(KNOWN);
    await expect(
      sut.execute({ accountId: "a", contactId, channels: ["WHATSAPP"] }),
    ).resolves.toEqual({
      marketingStoppedAt: null,
      identities: [KNOWN.identities[0]],
      merges: [],
    });
  });

  it("asks for held messages only with inbox access", async () => {
    const read = vi.spyOn(contacts, "findIdentities");
    await sut.execute({
      accountId: "a",
      contactId,
      channels: ["WHATSAPP"],
      inbox: true,
    });
    expect(read).toHaveBeenCalledWith("a", contactId, ["WHATSAPP"], 100, true);
    read.mockRestore();
  });

  it("is a 404 for another account", async () => {
    await expect(
      sut.execute({ accountId: "b", contactId, channels: ["WHATSAPP"] }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: ErrorCodes.CONTACT_NOT_FOUND,
    });
  });
});
