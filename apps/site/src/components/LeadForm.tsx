import { useRef, useState, type FormEvent } from "react";
import { Button, chakra, Field, Flex, Input, Text } from "@chakra-ui/react";
import { ArrowRight, CircleCheck } from "lucide-react";
import { SITE_LEAD_LIMITS, type SiteLeadSource } from "@kacto/shared-types";
import { useCopy } from "../content";
import { joinWaitlist, phoneNumber, readUtm } from "../waitlist";
import { PhoneInput, type PhoneDraft } from "./PhoneInput";

type Key = "name" | "email" | "phone";
export type Registration = { joined: boolean; onJoined: () => void };

export function LeadForm({
  source,
  joined,
  onJoined,
}: Registration & { source: SiteLeadSource }) {
  const { hero, form: c } = useCopy();
  const [phoneDraft, setPhoneDraft] = useState<PhoneDraft>({
    country: "BR",
    number: "",
  });
  const fields = [
    {
      key: "name",
      label: c.name,
      placeholder: c.placeholder,
      type: "text",
      autoComplete: "name",
    },
    {
      key: "email",
      label: c.email,
      placeholder: c.example,
      type: "email",
      autoComplete: "email",
    },
    { key: "phone", label: "WhatsApp" },
  ] as const;
  const [errors, setErrors] = useState<Partial<Record<Key, keyof typeof c>>>(
    {},
  );
  const [feedback, setFeedback] = useState<
    "failed" | "limited" | "invalid" | ""
  >("");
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
    const phone = phoneNumber(value("phone"), phoneDraft.country);
    const found: typeof errors = {};
    if (name.length < 2) found.name = "badName";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) found.email = "badEmail";
    if (!phone) found.phone = "badPhone";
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
    else setFeedback(result);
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
          {c.success}
        </Text>
        <Text color="text.secondary">{c.saved}</Text>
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
          {key === "phone" ? (
            <PhoneInput
              value={phoneDraft}
              disabled={review || busy}
              invalid={!!errors.phone}
              onChange={(next) => {
                setPhoneDraft(next);
                if (errors.phone) setErrors({ ...errors, phone: undefined });
              }}
            />
          ) : (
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
          )}
          {errors[key] && (
            <Field.ErrorText fontSize="13px">{c[errors[key]]}</Field.ErrorText>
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
          {c[feedback]}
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
        fontSize={{ base: "14px", md: "16px" }}
        whiteSpace="normal"
        lineHeight="1.15"
        _hover={{ bg: "bg.brand.solid-hover" }}
      >
        {busy ? c.sending : hero.action} <ArrowRight size={18} aria-hidden />
      </Button>
      <Text
        fontSize="13px"
        lineHeight="1.5"
        color="text.secondary"
        textAlign="center"
      >
        {review ? c.review : c.notice}
      </Text>
    </chakra.form>
  );
}
