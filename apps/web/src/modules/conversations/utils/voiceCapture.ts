import { MAX_VOICE_SECONDS } from "./voiceEncoding";

export type VoiceCapture = ReturnType<typeof captureVoice>;

/** Release tracks on every exit, including an unexpected device disconnect. */
export function captureVoice(stream: MediaStream, onInterrupted: () => void) {
  const [track] = stream.getAudioTracks();
  const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
  const parts: Blob[] = [];
  const meter = new AudioContext();
  const analyser = meter.createAnalyser();
  analyser.fftSize = 512;
  const readings = new Float32Array(analyser.fftSize);
  let elapsed = 0;
  let start = performance.now();
  const seconds = () =>
    Math.min(
      MAX_VOICE_SECONDS,
      (elapsed +
        (recorder.state === "recording" ? performance.now() - start : 0)) /
        1000,
    );
  const release = () => {
    track.onended = null;
    stream.getTracks().forEach((t) => t.stop());
    void meter.close().catch(() => undefined);
  };
  const discard = () => {
    recorder.onstop = recorder.onerror = recorder.ondataavailable = null;
    if (recorder.state !== "inactive") recorder.stop();
    release();
  };
  try {
    meter.createMediaStreamSource(stream).connect(analyser);
    recorder.ondataavailable = ({ data }) => {
      if (data.size) parts.push(data);
    };
    recorder.onstop = recorder.onerror = track.onended = onInterrupted;
    recorder.start(1000);
    start = performance.now();
  } catch (error) {
    discard();
    throw error;
  }
  return {
    seconds,
    discard,
    level() {
      analyser.getFloatTimeDomainData(readings);
      let peak = 0;
      for (const x of readings) peak = Math.max(peak, Math.abs(x));
      return Math.min(1, Math.sqrt(peak) * 1.5);
    },
    pause() {
      elapsed = seconds() * 1000;
      recorder.pause();
      track.enabled = false;
    },
    resume() {
      track.enabled = true;
      start = performance.now();
      recorder.resume();
    },
    finish: () =>
      new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("Recording interrupted"));
        recorder.onstop = () =>
          resolve(new Blob(parts, { type: recorder.mimeType }));
        recorder.stop();
        release();
      }),
  };
}
