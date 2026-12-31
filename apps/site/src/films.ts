import platformPoster from "./assets/platform.webp";
import type { Language } from "./content";

export const topics = [
  "inbox",
  "people",
  "deals",
  "account",
  "channels",
  "knowledge",
  "agents",
  "email",
  "marketplace",
  "imports",
  "webhooks",
] as const;
const media = import.meta.glob<string>("./assets/tours/*/*.{mp4,webp,vtt}", {
  eager: true,
  query: "?url",
  import: "default",
});
const seconds = {
  pt: [74, 73, 76, 74, 78, 80, 79, 79, 79, 77, 78],
  en: [74, 71, 72, 73, 73, 74, 80, 77, 80, 78, 80],
  es: [70, 70, 70, 75, 74, 75, 80, 78, 79, 76, 69],
};
export type FilmIndex = number | "platform";

export function film(lang: Language, index: FilmIndex) {
  if (index === "platform") {
    const base = "./assets/tours/" + lang + "/platform";
    return {
      duration: "0:49",
      poster: platformPoster,
      src: media[base + ".mp4"],
      captions: media[base + ".vtt"],
    };
  }
  const base = "./assets/tours/" + lang + "/" + topics[index];
  return {
    duration:
      Math.floor(seconds[lang][index] / 60) +
      ":" +
      String(seconds[lang][index] % 60).padStart(2, "0"),
    poster: media[base + ".webp"],
    src: media[base + ".mp4"],
  };
}
