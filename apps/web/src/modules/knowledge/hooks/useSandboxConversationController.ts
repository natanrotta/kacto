import { useRef, useState } from "react";

import { useTranslation } from "react-i18next";

import { useKnowledgeSearchMutation } from "@/modules/knowledge/application/mutations/useKnowledgeMutations";

export function useSandboxConversationController({
  input,
}: {
  input: React.RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  const [question, setQuestion] = useState("");
  const search = useKnowledgeSearchMutation();
  const body = useRef<HTMLDivElement>(null);
  function clear() {
    setQuestion("");
    search.reset();
    input.current?.focus();
  }
  return { input, t, question, setQuestion, search, body, clear };
}
