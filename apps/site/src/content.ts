import { createContext, useContext } from "react";
import { copy as pt } from "./locales/pt";
import { copy as en } from "./locales/en";
import { copy as es } from "./locales/es";

const content = { pt, en, es };
export type Language = keyof typeof content;
export const LanguageContext = createContext<Language>("pt");
export function useCopy() {
  const language = useContext(LanguageContext);
  return { ...content[language], language };
}
export function languageFromUrl(): Language {
  const value = new URLSearchParams(location.search).get("lang");
  return value === "es" || value === "en" ? value : "pt";
}
