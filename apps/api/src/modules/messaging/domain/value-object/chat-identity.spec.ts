import { chatIdentity, deviceTypeOf, webhookPerson } from "./chat-identity";

const identity = (
  channel: string,
  identifier_type: string,
  external_id: string,
  scope = "",
) => ({ channel, identifier_type, external_id, scope });

describe("chatIdentity", () => {
  it("reads only what the chat's channel gave, the newest first", () => {
    const identities = [
      identity("WHATSAPP_WEB", "LID", "99"),
      identity("WHATSAPP_WEB", "PHONE", "5511"),
      identity("WHATSAPP_WEB", "PHONE", "5522"),
      identity("WHATSAPP_CLOUD", "BSUID", "BR.1", "business"),
      identity("WHATSAPP_CLOUD", "BSUID", "BR.2", "another"),
    ];
    expect(chatIdentity("WHATSAPP", null, identities)).toEqual({
      phone: "5511",
      username: null,
      lid: "99",
      igsid: null,
      bsuid: null,
    });
    expect(
      chatIdentity("WHATSAPP_OFFICIAL", "business", identities),
    ).toMatchObject({ phone: null, lid: null, bsuid: "BR.1" });
  });
});

describe("webhookPerson", () => {
  const person = {
    contactId: "c1",
    phone: "5511",
    username: null,
    lid: "99",
    bsuid: null,
    igsid: null,
  };

  it("carries the ids alone, never a name", () => {
    expect(webhookPerson({ ...person, name: "Ana" } as typeof person)).toEqual(
      person,
    );
  });

  it.each([null, undefined, { ...person, contactId: null }])(
    "is nobody without a contact",
    (nobody) => expect(webhookPerson(nobody)).toBeNull(),
  );
});

it("names a channel by the type of its devices", () => {
  expect(
    (["WHATSAPP_WEB", "WHATSAPP_CLOUD", "INSTAGRAM"] as const).map(
      deviceTypeOf,
    ),
  ).toEqual(["WHATSAPP", "WHATSAPP_OFFICIAL", "INSTAGRAM"]);
});
