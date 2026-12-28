import { toRawText } from "./raw-text";

describe("toRawText", () => {
  it("keeps one kind of line break, and the tab", () => {
    expect(toRawText("a\r\nb\rc\n\td")).toBe("a\nb\nc\n\td");
    // Word's line break, a page break, and Unicode's own.
    expect(toRawText("a\vb\fc\u2028d\u2029e")).toBe("a\nb\nc\nd\ne");
  });

  it("takes out what is not text, and nothing else", () => {
    expect(toRawText("a\u0000b\u001bc\u007fd\u0085e")).toBe("abcde");
    expect(toRawText("Olá, João! 👋")).toBe("Olá, João! 👋");
  });
});
