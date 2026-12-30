import { useState } from "react";
const fold = (text: string) =>
  text.toLocaleLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function useOptionSearch() {
  const [term, setTerm] = useState("");
  const words = fold(term.trim()).split(/\s+/);
  return {
    term,
    setTerm,
    reset: () => setTerm(""),
    matches: (...labels: string[]) => {
      const text = fold(labels.join(" "));
      return words.every((word) => text.includes(word));
    },
  };
}
