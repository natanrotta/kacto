import type { DeviceType } from "@kacto/shared-types";
import { MAX_VOICE_SECONDS, VOICE_RATE, waveFile } from "./voiceEncoding";

/** MediaRecorder can produce WebM, MP4 or Ogg. Decode locally instead of relabeling bytes. */
export async function voiceFile(
  blob: Blob,
  channel: DeviceType,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const context = new OfflineAudioContext(1, 1, VOICE_RATE);
  const audio = await context.decodeAudioData(await blob.arrayBuffer());
  signal.throwIfAborted();
  const samples = audio
    .getChannelData(0)
    .slice(0, MAX_VOICE_SECONDS * VOICE_RATE);
  if (samples.length < VOICE_RATE / 4) throw new Error("Short recording");
  if (audio.numberOfChannels > 1) {
    const right = audio.getChannelData(1);
    for (let i = 0; i < samples.length; i++)
      samples[i] = (samples[i] + right[i]) / 2;
  }
  if (channel === "INSTAGRAM") return waveFile(samples);
  const worker = new Worker(
    new URL("./voiceEncoder.worker.ts", import.meta.url),
    { type: "module" },
  );
  return new Promise<File>((resolve, reject) => {
    const fail = () => reject(new Error("Could not encode voice"));
    signal.addEventListener("abort", fail, { once: true });
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.onmessage = ({ data }: MessageEvent<File | null>) =>
      data ? resolve(data) : fail();
    worker.postMessage(samples, [samples.buffer]);
  }).finally(() => worker.terminate());
}
