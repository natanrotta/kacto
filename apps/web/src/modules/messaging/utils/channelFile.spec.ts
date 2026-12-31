import { describe, expect, it } from "vitest";
import { CHANNEL_MEDIA } from "@kacto/shared-types";
import {
  acceptOfChannel,
  acceptOfSend,
  checkChannelFile,
  fileLimitsOf,
  formatLimit,
  mediaRuleOf,
  sendTypeOfFile,
} from "./channelFile";

const KB = 1024;
const MB = 1024 * KB;
const file = (name: string, type: string, size = 10) => ({ name, type, size });
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe("checkChannelFile", () => {
  it("takes a GIF as an image on Instagram, and as a video elsewhere", () => {
    expect(
      checkChannelFile(file("a.gif", "image/gif"), "gif", "INSTAGRAM"),
    ).toEqual({ mimeType: "image/gif" });
    expect(
      checkChannelFile(file("a.gif", "image/gif"), "gif", "WHATSAPP").problem,
    ).toBe("type");
    expect(
      checkChannelFile(file("a.mp4", "video/mp4"), "gif", "WHATSAPP_OFFICIAL"),
    ).toEqual({ mimeType: "video/mp4" });
    expect(
      checkChannelFile(file("a.mp4", "video/mp4"), "gif", "INSTAGRAM").problem,
    ).toBe("type");
  });

  it("takes a sticker only as a WebP of up to 500 KB", () => {
    const webp = (size: number) => file("s.webp", "image/webp", size);
    expect(checkChannelFile(webp(500 * KB), "sticker", "WHATSAPP")).toEqual({
      mimeType: "image/webp",
    });
    expect(checkChannelFile(webp(500 * KB + 1), "sticker", "WHATSAPP")).toEqual(
      { problem: "size", maxBytes: 500 * KB },
    );
    expect(
      checkChannelFile(file("s.png", "image/png"), "sticker", "WHATSAPP")
        .problem,
    ).toBe("type");
  });

  it("takes only a PDF as a document on Instagram", () => {
    const docx = file(
      "a.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(checkChannelFile(docx, "document", "INSTAGRAM").problem).toBe(
      "type",
    );
    expect(checkChannelFile(docx, "document", "WHATSAPP")).toEqual({
      mimeType: docx.type,
    });
    expect(
      checkChannelFile(file("a.pdf", ""), "document", "INSTAGRAM"),
    ).toEqual({ mimeType: "application/pdf" });
  });

  it.each([
    ["WHATSAPP", 32 * MB],
    ["WHATSAPP_OFFICIAL", 5 * MB],
    ["INSTAGRAM", 8 * MB],
  ] as const)("holds an image on %s to %i bytes", (channel, max) => {
    expect(
      checkChannelFile(file("a.png", "image/png", max), "image", channel),
    ).toEqual({ mimeType: "image/png" });
    expect(
      checkChannelFile(file("a.png", "image/png", max + 1), "image", channel),
    ).toEqual({ problem: "size", maxBytes: max });
  });

  it("refuses an empty file, and a type that takes none", () => {
    expect(
      checkChannelFile(file("a.png", "image/png", 0), "image", "WHATSAPP")
        .problem,
    ).toBe("empty");
    expect(
      checkChannelFile(file("a.png", "image/png"), "text", "WHATSAPP").problem,
    ).toBe("type");
  });
});

it("knows no file for the types without one", () => {
  expect(mediaRuleOf("location", "WHATSAPP")).toBeNull();
  expect(mediaRuleOf("sticker", "INSTAGRAM")).toBeNull();
  expect(mediaRuleOf("audio", "INSTAGRAM")).toBe(CHANNEL_MEDIA.INSTAGRAM.audio);
});

it("offers in the picker only what the channel takes", () => {
  const accept = acceptOfSend("gif", "INSTAGRAM").split(",");
  expect(accept).toContain("image/gif");
  expect(accept).not.toContain("video/mp4");
  expect(acceptOfSend("sticker", "WHATSAPP").split(",")).toEqual([
    "image/webp",
    ".webp",
  ]);
});

it("says the formats and the size before a file is chosen", () => {
  expect(fileLimitsOf("image", "WHATSAPP_OFFICIAL")).toEqual({
    formats: "JPG, PNG, WEBP",
    max: "5 MB",
  });
  expect(fileLimitsOf("sticker", "WHATSAPP")).toEqual({
    formats: "WEBP",
    max: "500 KB",
  });
  expect(fileLimitsOf("text", "WHATSAPP")).toBeNull();
  expect(formatLimit(16 * MB)).toBe("16 MB");
});

describe("sendTypeOfFile", () => {
  it("sends a file as the first kind the channel takes it as", () => {
    expect(sendTypeOfFile(file("a.png", "image/png"), "WHATSAPP")).toBe(
      "image",
    );
    expect(sendTypeOfFile(file("a.pdf", "application/pdf"), "WHATSAPP")).toBe(
      "document",
    );
    // A WebP is taken as an image first: the image comes before the sticker.
    expect(sendTypeOfFile(file("a.webp", "image/webp"), "WHATSAPP")).toBe(
      "image",
    );
    expect(sendTypeOfFile(file("a.mp3", "audio/mpeg"), "WHATSAPP")).toBe(
      "audio",
    );
  });

  it("finds no kind for a file the channel does not send", () => {
    expect(sendTypeOfFile(file("a.docx", DOCX_MIME), "INSTAGRAM")).toBeNull();
    expect(
      sendTypeOfFile(file("a.exe", "application/x-msdownload"), "WHATSAPP"),
    ).toBeNull();
  });
});

describe("acceptOfChannel", () => {
  it("offers every file the channel sends, and only those", () => {
    const accept = acceptOfChannel("INSTAGRAM").split(",");
    expect(accept).toContain("image/png");
    expect(accept).not.toContain(DOCX_MIME);
  });
});

it.each([
  ["WHATSAPP", "a.opus", "application/ogg", "audio/ogg", 32],
  ["WHATSAPP_OFFICIAL", "a.ogg", "audio/ogg; codecs=opus", "audio/ogg", 16],
  ["WHATSAPP_OFFICIAL", "a.mp3", "audio/mp3", "audio/mpeg", 16],
  ["WHATSAPP", "a.amr", "", "audio/amr", 32],
  ["INSTAGRAM", "a.m4a", "video/mp4", "audio/mp4", 25],
  ["INSTAGRAM", "a.wav", "audio/x-wav", "audio/wav", 25],
  ["INSTAGRAM", "a.aac", "audio/x-aac", "audio/aac", 25],
] as const)(
  "routes %s %s as audio within the channel limit",
  (channel, name, type, mimeType, limit) => {
    const audio = file(name, type, limit * MB);
    expect(sendTypeOfFile(audio, channel)).toBe("audio");
    expect(checkChannelFile(audio, "audio", channel)).toEqual({ mimeType });
    expect(
      checkChannelFile({ ...audio, size: audio.size + 1 }, "audio", channel)
        .problem,
    ).toBe("size");
  },
);
it("rejects unsupported audio instead of falling back to documents", () => {
  expect(sendTypeOfFile(file("a.mp3", "audio/mpeg"), "INSTAGRAM")).toBeNull();
  expect(
    sendTypeOfFile(file("a.wav", "audio/wav"), "WHATSAPP_OFFICIAL"),
  ).toBeNull();
  expect(sendTypeOfFile(file("a.ogg", "audio/ogg"), "INSTAGRAM")).toBeNull();
});
