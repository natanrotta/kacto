import { test, expect } from "../../fixtures/auth.fixture";
import {
  createMockDevice,
  createMockChat,
  createMockInboxPage,
  createMockMessagesPage,
} from "../../fixtures/test-data";
import { InboxPage } from "../../pages/conversations/InboxPage.page";
import { isVoiceOgg } from "@kacto/shared-types";

declare global {
  interface Window {
    voiceTrack?: MediaStreamTrack;
    denyMicrophone?: boolean;
    grantPendingRequest?: () => void;
  }
}

for (const type of ["WHATSAPP", "WHATSAPP_OFFICIAL", "INSTAGRAM"]) {
  test(`records a voice message for ${type} and sends once on finish`, async ({
    page,
  }) => {
    const device = createMockDevice({
      id: "voice-device",
      name: "Atendimento",
      type,
      status: type === "WHATSAPP" ? "CONNECTED" : "ACTIVE",
    });
    const chat = {
      ...createMockChat({
        id: "voice-chat",
        deviceId: device.id,
        type,
        lastInboundAt: new Date().toISOString(),
      }),
      windowClosesAt: new Date(Date.now() + 3600000).toISOString(),
    };
    const routes: [string, unknown][] = [
      ["**/api/devices", [device]],
      ["**/api/chats/list", createMockInboxPage([chat])],
      [
        `**/api/devices/${device.id}/chats/messages`,
        createMockMessagesPage([], { windowClosesAt: chat.windowClosesAt }),
      ],
    ];
    for (const [url, data] of routes) {
      await page.route(url, (route) =>
        route.fulfill({ json: { ok: true, data } }),
      );
    }
    // Real MediaRecorder and encoder, no physical microphone or channel delivery.
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        if (window.denyMicrophone)
          throw new DOMException("denied", "NotAllowedError");
        const audio = new AudioContext();
        await audio.resume();
        const sink = audio.createMediaStreamDestination();
        const tone = audio.createOscillator();
        tone.connect(sink);
        tone.start();
        window.voiceTrack = sink.stream.getAudioTracks()[0];
        return sink.stream;
      };
    });
    const uploads: Buffer[] = [];
    const messages: unknown[] = [];
    const mimeType = type === "INSTAGRAM" ? "audio/wav" : "audio/ogg";
    await page.route("**/api/media", (route) => {
      const req = route.request();
      const bytes = req.postDataBuffer()!;
      uploads.push(bytes);
      expect(req.headers()["content-type"]).toBe(mimeType);
      return route.fulfill({
        status: 201,
        json: {
          ok: true,
          data: {
            id: "voice",
            mimeType,
            kind: "audio",
            sizeBytes: bytes.length,
            fileName: req.headers()["x-file-name"],
          },
        },
      });
    });
    await page.route(`**/api/devices/${device.id}/messages`, (route) => {
      messages.push(route.request().postDataJSON().message);
      return route.fulfill({
        status: 202,
        json: {
          ok: true,
          data: { messageId: "voice", chatId: chat.id, status: "SENT" },
        },
      });
    });

    const inbox = new InboxPage(page);
    await inbox.goto();
    await inbox.openChat(chat.name);
    const record = page.getByTestId("composer-record");
    const send = page.getByTestId("voice-send");
    const trackState = () => page.evaluate(() => window.voiceTrack?.readyState);
    await expect(record).toBeVisible();
    expect(await trackState()).toBeUndefined();
    if (type === "WHATSAPP") {
      await page.evaluate(() => {
        window.denyMicrophone = true;
      });
      await record.click();
      const permission = page.getByRole("dialog", {
        name: /microfone|microphone/i,
      });
      await expect(permission).toBeVisible();
      const retry = permission.getByRole("button", {
        name: /tentar novamente|try again/i,
      });
      await expect(retry).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(record).toBeFocused();
      await record.click();
      await expect(permission).toBeVisible();
      expect(await trackState()).toBeUndefined();
      await page.evaluate(() => {
        window.denyMicrophone = false;
      });
      // A grant that arrives after cancelling must release the track without recording.
      await page.evaluate(() => {
        const request = navigator.mediaDevices.getUserMedia;
        navigator.mediaDevices.getUserMedia = (constraints) =>
          new Promise((resolve) => {
            window.grantPendingRequest = () => {
              navigator.mediaDevices.getUserMedia = request;
              resolve(request(constraints));
            };
          });
      });
      await retry.click();
      await page.getByTestId("voice-discard").click();
      await page.evaluate(() => window.grantPendingRequest?.());
      await expect.poll(trackState).toBe("ended");
      await expect(record).toBeVisible();
      expect(uploads).toHaveLength(0);
      expect(messages).toHaveLength(0);

      await page.evaluate(() => {
        window.denyMicrophone = true;
      });
      await record.click();
      await expect(permission).toBeVisible();
      await page.evaluate(() => {
        window.denyMicrophone = false;
      });
      await retry.click();
      await expect(permission).not.toBeVisible();
      await expect(send).toBeVisible();
      await page.getByTestId("voice-discard").click();
      await expect.poll(trackState).toBe("ended");
    }
    await record.click();
    await expect(send).toBeEnabled();
    const toggle = page.getByTestId("voice-toggle");
    await toggle.click();
    expect(await page.evaluate(() => window.voiceTrack?.enabled)).toBe(false);
    // Measure wall time separately so a pause encoded as silence fails.
    const pausedAt = await page.evaluate(() => performance.now());
    await expect
      .poll(() => page.evaluate(() => performance.now()), { intervals: [350] })
      .toBeGreaterThan(pausedAt + 1200);
    await toggle.click();
    expect(await page.evaluate(() => window.voiceTrack?.enabled)).toBe(true);
    await expect(page.getByRole("timer")).toHaveText("0:01");
    expect(uploads).toHaveLength(0);
    await send.click();
    await expect.poll(trackState).toBe("ended");
    await expect
      .poll(() => messages)
      .toEqual([{ type: "audio", media: { id: "voice" } }]);
    expect(uploads).toHaveLength(1);
    const bytes = uploads[0]!;
    if (type === "INSTAGRAM") {
      expect(bytes.toString("ascii", 8, 12)).toBe("WAVE");
      expect(bytes.readUInt32LE(24)).toBe(16000);
    } else {
      expect(isVoiceOgg(bytes)).toBe(true);
    }
    const duration = await page.evaluate(async (encoded) => {
      const context = new OfflineAudioContext(1, 1, 16000);
      const data = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      return (await context.decodeAudioData(data.buffer)).duration;
    }, bytes.toString("base64"));
    expect(duration).toBeGreaterThan(0.5);
    expect(duration).toBeLessThan(2.2);
    await expect(record).toBeVisible();
  });
}
