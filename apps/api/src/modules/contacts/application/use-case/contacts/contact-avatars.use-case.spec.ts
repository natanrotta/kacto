import type { IContactsRepository } from "@modules/contacts/domain/repository/contacts-repository.interface";
import { makeContact } from "@modules/contacts/test/contact.factory";
import { InMemoryContactsRepository } from "@modules/contacts/test/in-memory-contacts.repository";
import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { ContactAvatarsUseCase } from "./contact-avatars.use-case";

describe("ContactAvatarsUseCase", () => {
  it("skips lookup when the page or the visible channels are empty", async () => {
    const repo = new InMemoryContactsRepository(new InMemoryTagsRepository());
    const lookup = vi.spyOn(repo, "findAvatarSources");
    const service = new ContactAvatarsUseCase(repo);
    const page = [makeContact().toJSON()];
    await expect(
      service.execute("account-1", [], ["WHATSAPP"]),
    ).resolves.toEqual([]);
    await expect(service.execute("account-1", page, [])).resolves.toBe(page);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("looks up only authorized channels for that account, preserving order and source data", async () => {
    const repo: IContactsRepository = new InMemoryContactsRepository(
      new InMemoryTagsRepository(),
    );
    const lookup = vi.spyOn(repo, "findAvatarSources").mockResolvedValue([
      {
        contactId: "second",
        chatId: "chat-2",
        key: "private/path/picture 2",
      },
    ]);
    const page = ["first", "second"].map((id) => makeContact({ id }).toJSON());
    const result = await new ContactAvatarsUseCase(repo).execute(
      "account-1",
      page,
      ["WHATSAPP"],
    );
    expect(lookup).toHaveBeenCalledWith(
      "account-1",
      ["first", "second"],
      ["WHATSAPP"],
    );
    expect(result).toEqual([
      page[0],
      { ...page[1], avatarUrl: "/media/avatars/chat-2?v=picture%202" },
    ]);
    expect(page[1]?.avatarUrl).toBeUndefined();
  });
});
