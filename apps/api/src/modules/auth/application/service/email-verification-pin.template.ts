/**
 * Renders the HTML + plain-text bodies for the e-mail-confirmation PIN
 * e-mail. Locale-aware (pt-BR / en / es) and built on the shared Kacto CRM e-mail
 * layout, mirroring the password-reset template. The 6-digit PIN is shown
 * prominently — there is no link to click; the user types the code back into
 * the app.
 *
 * Locale comes from `user.language` (the row is already loaded to issue the
 * PIN, so the preference is available).
 */

import { escapeHtml } from "@shared/util/html";
import {
  EMAIL_PALETTE,
  type EmailLocale,
  renderKactoEmailLayout,
  resolveEmailLocale,
  stripHtml,
} from "@shared/util/email/email-layout";

export type EmailVerificationPinLocale = EmailLocale;

export interface EmailVerificationPinVars {
  userName: string;
  /** The plaintext 6-digit code. Never logged — only rendered into the mail. */
  pin: string;
  /** PIN TTL in minutes — surfaced in the copy so users know the window. */
  ttlMinutes: number;
  /** Absolute URL to the Kacto CRM logo (e.g. `${FRONTEND_URL}/kacto-email.png`).
   *  Must be absolute — e-mail clients can't resolve app-relative paths. */
  logoUrl: string;
  /** Defaults to pt-BR when omitted or unknown. */
  locale?: string;
}

export interface EmailVerificationPinBodies {
  subject: string;
  html: string;
  text: string;
}

interface CopyBundle {
  subject: string;
  preheader: string;
  brand: string;
  brandTagline: string;
  headline: (name: string) => string;
  bodyIntro: string;
  codeLabel: string;
  expiryHint: (ttlMinutes: number) => string;
  ignore: string;
}

const COPY: Record<EmailVerificationPinLocale, CopyBundle> = {
  "pt-BR": {
    subject: "Seu código de confirmação — Kacto CRM",
    preheader: "Confirme seu e-mail para continuar na Kacto CRM.",
    brand: "Kacto CRM",
    brandTagline: "Kacto CRM",
    headline: (name) => `Olá, ${name}`,
    bodyIntro:
      "Use o código abaixo para confirmar seu e-mail e continuar criando sua conta.",
    codeLabel: "Seu código de confirmação",
    expiryHint: (ttl) =>
      `O código expira em <strong style="color:${EMAIL_PALETTE.textStrong};">${ttl} minutos</strong>.`,
    ignore:
      "Se você não criou uma conta na Kacto CRM, pode ignorar este e-mail com segurança.",
  },
  en: {
    subject: "Your confirmation code — Kacto CRM",
    preheader: "Confirm your email to continue on Kacto CRM.",
    brand: "Kacto CRM",
    brandTagline: "Kacto CRM",
    headline: (name) => `Hi ${name},`,
    bodyIntro:
      "Use the code below to confirm your email and finish creating your account.",
    codeLabel: "Your confirmation code",
    expiryHint: (ttl) =>
      `The code expires in <strong style="color:${EMAIL_PALETTE.textStrong};">${ttl} minutes</strong>.`,
    ignore:
      "If you didn't create a Kacto CRM account, you can safely ignore this email.",
  },
  es: {
    subject: "Tu código de confirmación — Kacto CRM",
    preheader: "Confirma tu correo para continuar en Kacto CRM.",
    brand: "Kacto CRM",
    brandTagline: "Kacto CRM",
    headline: (name) => `Hola, ${name}`,
    bodyIntro:
      "Usa el código de abajo para confirmar tu correo y terminar de crear tu cuenta.",
    codeLabel: "Tu código de confirmación",
    expiryHint: (ttl) =>
      `El código expira en <strong style="color:${EMAIL_PALETTE.textStrong};">${ttl} minutos</strong>.`,
    ignore:
      "Si no creaste una cuenta en Kacto CRM, puedes ignorar este correo con seguridad.",
  },
};

const LOGIN_COPY = {
  "pt-BR": {
    subject: "Seu código de acesso ao Kacto CRM",
    preheader: "Use este código para entrar na sua conta.",
    bodyIntro: "Digite o código abaixo na tela de acesso do Kacto CRM.",
    codeLabel: "Seu código de acesso",
    hint: "Não compartilhe este código com ninguém.",
    ignore:
      "Se você não tentou entrar, ignore este e-mail e revise a segurança da sua conta.",
  },
  en: {
    subject: "Your Kacto CRM login code",
    preheader: "Use this code to sign in to your account.",
    bodyIntro: "Enter the code below on the Kacto CRM sign-in screen.",
    codeLabel: "Your login code",
    hint: "Do not share this code with anyone.",
    ignore:
      "If you didn't try to sign in, ignore this email and review your account security.",
  },
  es: {
    subject: "Tu código de acceso a Kacto CRM",
    preheader: "Usa este código para entrar en tu cuenta.",
    bodyIntro: "Introduce el código en la pantalla de acceso de Kacto CRM.",
    codeLabel: "Tu código de acceso",
    hint: "No compartas este código con nadie.",
    ignore:
      "Si no intentaste entrar, ignora este correo y revisa la seguridad de tu cuenta.",
  },
};

type CodeVars = Omit<EmailVerificationPinVars, "ttlMinutes">;

export function renderLoginCodeEmail(
  vars: CodeVars,
): EmailVerificationPinBodies {
  const locale = resolveEmailLocale(vars.locale);
  const login = LOGIN_COPY[locale];
  return renderCode(
    vars,
    locale,
    { ...COPY[locale], ...login },
    escapeHtml(login.hint),
  );
}

export function renderEmailVerificationPinEmail(
  vars: EmailVerificationPinVars,
): EmailVerificationPinBodies {
  const locale = resolveEmailLocale(vars.locale);
  const copy = COPY[locale];
  return renderCode(vars, locale, copy, copy.expiryHint(vars.ttlMinutes));
}

function renderCode(
  vars: CodeVars,
  locale: EmailLocale,
  copy: Omit<CopyBundle, "expiryHint">,
  hintHtml: string,
): EmailVerificationPinBodies {
  const p = EMAIL_PALETTE;

  // Escape defensively even though the PIN is digits-only.
  const pinSafe = escapeHtml(vars.pin);

  const subject = copy.subject;

  // Card body: headline → intro → code box → expiry hint.
  const bodyHtml = `<h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:600;color:${p.textStrong};letter-spacing:-0.015em;">
                  ${escapeHtml(copy.headline(vars.userName))}
                </h1>
                <p style="margin:16px 0 0 0;font-size:15px;line-height:1.6;color:${p.textBody};">
                  ${escapeHtml(copy.bodyIntro)}
                </p>
                <p style="margin:28px 0 8px 0;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${p.textFaint};">
                  ${escapeHtml(copy.codeLabel)}
                </p>
                <div style="display:inline-block;padding:14px 18px;border-radius:12px;background-color:${p.codeBg};border:1px solid ${p.codeBorder};font-size:30px;font-weight:700;letter-spacing:0.22em;color:${p.codeText};font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">
                  ${pinSafe}
                </div>
                <p style="margin:16px 0 0 0;font-size:13px;line-height:1.5;color:${p.textSecondary};">
                  ${hintHtml}
                </p>`;

  const footerHtml = `<p style="margin:0;font-size:12px;line-height:1.5;color:${p.textMuted};">
                  ${escapeHtml(copy.ignore)}
                </p>`;

  const html = renderKactoEmailLayout({
    locale,
    subject,
    previewText: copy.preheader,
    brand: copy.brand,
    brandTagline: copy.brandTagline,
    logoUrl: vars.logoUrl,
    bodyHtml,
    footerHtml,
  });

  const text = [
    stripHtml(copy.headline(vars.userName)),
    "",
    copy.bodyIntro,
    "",
    `${copy.codeLabel}: ${vars.pin}`,
    stripHtml(hintHtml),
    "",
    copy.ignore,
    "",
    `— ${copy.brand}`,
  ].join("\n");

  return { subject, html, text };
}
