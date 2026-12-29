import {
  buildUserJid,
  isConversationJid,
  isGroupJid,
  phoneOfJid,
  toDigits,
} from "./wa-jid";

describe("wa-jid", () => {
  it("strips any phone mask", () => {
    expect(toDigits("+55 (11) 99999-9999")).toBe("5511999999999");
  });

  it("builds a user JID and reads the phone back", () => {
    const jid = buildUserJid("5511999999999");
    expect(jid).toBe("5511999999999@s.whatsapp.net");
    expect(phoneOfJid(jid)).toBe("5511999999999");
  });

  it("never mistakes a LID or a group id for a phone", () => {
    expect(phoneOfJid("99887766554433@lid")).toBeNull();
    expect(phoneOfJid("5511999999999-123@g.us")).toBeNull();
  });

  it("opens chats only for an individual or a group", () => {
    for (const jid of ["123@lid", "123@s.whatsapp.net", "123-4@g.us"])
      expect(isConversationJid(jid)).toBe(true);
    for (const jid of [
      "@lid",
      "1 2@lid",
      "1@2@lid",
      "1@lid@",
      "status@broadcast",
      "1@newsletter",
    ])
      expect(isConversationJid(jid)).toBe(false);
  });

  it("recognizes groups only", () => {
    expect(isGroupJid("1@g.us")).toBe(true);
    expect(isGroupJid("1@lid")).toBe(false);
    expect(isGroupJid("g.us@lid")).toBe(false);
  });
});
