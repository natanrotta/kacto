import { ConflictError, ErrorCodes } from "@shared/error";
import { randomBytes, createHash } from "node:crypto";
import { CALENDAR_ZONE, type CalendarEventInput } from "@kacto/shared-types";
import type { IMailProvider } from "@shared/provider";
import { renderNoticeEmail } from "@shared/util/email/notice-email";
import { emailLogoUrl } from "@shared/util/email/email-layout";
import { interval } from "../../domain/calendar";
import type { MakeInvitation } from "../../domain/repository/calendar-repository.interface";

export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const translations = {
  "pt-BR": [
    "Convite para um evento",
    "Confirmar presença",
    "Horário de Brasília",
    "Se não reconhece este evento, ignore esta mensagem.",
  ],
  en: [
    "Event invitation",
    "Confirm attendance",
    "Brasília time",
    "If you don't recognize this event, ignore this message.",
  ],
  es: [
    "Invitación a un evento",
    "Confirmar asistencia",
    "Hora de Brasilia",
    "Si no reconoces este evento, ignora este mensaje.",
  ],
} as const;

export function prepareInvitation(
  event: CalendarEventInput,
  frontend: string,
  mail: IMailProvider,
  language: string,
  recipient?: string,
): MakeInvitation {
  const locale = language.startsWith("en")
    ? "en"
    : language.startsWith("es")
      ? "es"
      : "pt-BR";
  const [subject, cta, zone, footer] = translations[locale];
  const { starts_at, ends_at } = interval(event);
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: CALENDAR_ZONE,
    dateStyle: "long",
    timeStyle: "short",
    hourCycle: "h23",
  });
  return (to, company, owner) => {
    if (recipient && digest(to) !== recipient)
      throw new ConflictError(
        "Recipient changed",
        undefined,
        ErrorCodes.CALENDAR_CHANGED,
      );
    const token = randomBytes(32).toString("base64url");
    const url = new URL("/calendar/confirm", frontend);
    url.hash = token;
    const body = renderNoticeEmail({
      locale,
      subject,
      brandTagline: company,
      headline: event.title,
      why: [company, owner].filter(Boolean).join(" · "),
      highlight: company || "Kacto CRM",
      now: format.formatRange(starts_at, ends_at) + " · " + zone,
      cta,
      url: url.href,
      logoUrl: emailLogoUrl(frontend),
      footer,
    });
    const input = { to, ...body, sender: "contato" as const };
    return {
      mail: input,
      hash: digest(token),
      emailHash: digest(to),
      intent: mail.deferred?.prepare(input),
    };
  };
}
