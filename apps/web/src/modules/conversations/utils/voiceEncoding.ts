/** PCM16 mono at 16 kHz fits ten minutes in Instagram's 25 MB budget. */
export const VOICE_RATE = 16_000;
export const MAX_VOICE_SECONDS = 600;

export function waveFile(samples: Float32Array) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (at: number, value: string) => {
    new Uint8Array(buffer, at, value.length).set(
      new TextEncoder().encode(value),
    );
  };
  text(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, VOICE_RATE, true);
  view.setUint32(28, VOICE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, buffer.byteLength - 44, true);
  for (let i = 0; i < samples.length; i++) {
    const level = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      44 + i * 2,
      Math.round(level * (level < 0 ? 32768 : 32767)),
      true,
    );
  }
  return new File([buffer], "audio.wav", { type: "audio/wav" });
}
