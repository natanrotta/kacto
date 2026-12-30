import { useRef, useState, type FormEvent } from "react";
import { Button, chakra, Field, Flex, Input, Text } from "@chakra-ui/react";
import { ArrowRight, CircleCheck } from "lucide-react";
import { SITE_LEAD_LIMITS, type SiteLeadSource } from "@kacto/shared-types";
import { hero } from "../content";
import { joinWaitlist, phoneNumber, readUtm } from "../waitlist";

const fields = [
  {
    key: "name",
    label: "Nome",
    placeholder: "Seu nome",
    type: "text",
    autoComplete: "name",
  },
  {
    key: "email",
    label: "E-mail",
    placeholder: "voce@empresa.com.br",
    type: "email",
    autoComplete: "email",
  },
  {
    key: "phone",
    label: "WhatsApp",
    placeholder: "(11) 99999-9999",
    type: "tel",
    autoComplete: "tel",
  },
] as const;
type Key = (typeof fields)[number]["key"];
const messages = {
  failed: "Não foi possível confirmar sua inscrição. Tente novamente.",
  limited: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  invalid: "Confira seu nome, e-mail e WhatsApp antes de enviar novamente.",
};
export type Registration = { joined: boolean; onJoined: () => void };

export function LeadForm({
  source,
  joined,
  onJoined,
}: Registration & { source: SiteLeadSource }) {
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const review = import.meta.env.MODE === "review";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (review || pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const name = value("name");
    const email = value("email").toLowerCase();
    const phone = phoneNumber(value("phone"));
    const found: typeof errors = {};
    if (name.length < 2) found.name = "Informe seu nome.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      found.email = "Informe um e-mail válido.";
    if (!phone) found.phone = "Informe o número com DDD ou código do país.";
    setErrors(found);
    setFeedback("");
    const first = fields.find(({ key }) => found[key]);
    if (first || !phone) {
      form.querySelector<HTMLInputElement>(`[name="${first?.key}"]`)?.focus();
      return;
    }
    pending.current = true;
    setBusy(true);
    const result = await joinWaitlist({
      name,
      email,
      phone,
      source,
      utm: readUtm(window.location.search),
      website: value("company_url") || undefined,
    });
    pending.current = false;
    setBusy(false);
    if (result === "saved") onJoined();
    else setFeedback(messages[result]);
  }

  if (joined)
    return (
      <Flex role="status" gap="3" align="start" direction="column" py="4">
        <CircleCheck
          color="var(--chakra-colors-text-brand)"
          size={36}
          aria-hidden
        />
        <Text fontWeight="600" fontSize="22px" letterSpacing="-.03em">
          Você está na lista!
        </Text>
        <Text color="text.secondary">
          Assim que houver uma vaga, vamos entrar em contato para conhecer a sua
          operação.
        </Text>
      </Flex>
    );

  return (
    <chakra.form
      noValidate
      onSubmit={submit}
      aria-busy={busy}
      display="grid"
      gap="15px"
    >
      {fields.map(({ key, label, ...props }) => (
        <Field.Root key={key} invalid={!!errors[key]} disabled={review || busy}>
          <Field.Label fontSize="14px" fontWeight="500">
            {label}
          </Field.Label>
          <Input
            name={key}
            required
            maxLength={SITE_LEAD_LIMITS[key]}
            {...props}
            onChange={() => {
              if (errors[key]) setErrors({ ...errors, [key]: undefined });
            }}
            h="48px"
            maxH="48px"
            px="14px"
            _placeholder={{ fontSize: "15px" }}
            fontSize="16px"
            bg="bg.surface"
            borderRadius="12px"
          />
          {errors[key] && (
            <Field.ErrorText fontSize="13px">{errors[key]}</Field.ErrorText>
          )}
        </Field.Root>
      ))}
      <chakra.input
        name="company_url"
        disabled={review}
        position="absolute"
        left="-10000px"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
      />
      {feedback && (
        <Text role="alert" fontSize="14px" color="status.error.fg">
          {feedback}
        </Text>
      )}
      <Button
        type="submit"
        disabled={review || busy}
        bg="bg.brand.solid"
        color="white"
        rounded="full"
        h="52px"
        mt="1"
        fontWeight="500"
        fontSize="16px"
        _hover={{ bg: "bg.brand.solid-hover" }}
      >
        {busy ? "Enviando…" : hero.action} <ArrowRight size={18} aria-hidden />
      </Button>
      <Text
        fontSize="13px"
        lineHeight="1.5"
        color="text.secondary"
        textAlign="center"
      >
        {review
          ? "Prévia para revisão. As inscrições ainda estão fechadas."
          : "Usaremos seus dados para falar com você sobre a implementação do Kacto."}
      </Text>
    </chakra.form>
  );
}
