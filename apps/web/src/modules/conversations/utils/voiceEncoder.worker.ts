import opus from "@audio/encode-opus";
import { VOICE_RATE } from "./voiceEncoding";

// Loaded only when finishing a WhatsApp recording. Never block the inbox on libopus.
self.onmessage = async ({ data }: MessageEvent<Float32Array>) => {
  try {
    const encoder = await opus({
      sampleRate: VOICE_RATE,
      channels: 1,
      bitrate: 32,
      application: "voip",
      complexity: 5,
    });
    try {
      const pages: Uint8Array<ArrayBuffer>[] = [];
      for (let i = 0; i < data.length; i += VOICE_RATE) {
        const page = encoder.encode([data.subarray(i, i + VOICE_RATE)]);
        if (page.length) pages.push(page.slice());
      }
      pages.push(encoder.flush().slice());
      self.postMessage(new File(pages, "audio.ogg", { type: "audio/ogg" }));
    } finally {
      encoder.free();
    }
  } catch {
    self.postMessage(null);
  }
};
