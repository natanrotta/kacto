import { useEffect, useState } from "react";
import { Button, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { ErrorCodes, type SupportChallengeDTO } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { Field } from "@/design-system/primitives/field";
import { PinInput } from "@/design-system/primitives/pin-input";

interface SupportPinFormProps {
  challenge: SupportChallengeDTO;
  /** When the Google step stops taking resends (epoch ms). */
  resendUntil: number;
  verify: (challengeId: string, pin: string) => Promise<void>;
  resend: (challengeId: string) => Promise<SupportChallengeDTO>;
  busy: boolean;
  onResent: (next: SupportChallengeDTO) => void;
  onBack: () => void;
}

const GONE: string[] = [
  ErrorCodes.AUTH_EMAIL_VERIFICATION_PIN_EXPIRED,
  ErrorCodes.MAIL_SEND_FAILED,
];

/** The second step of the sign-in: the six digits e-mailed to the support user. */
export function SupportPinForm({
  challenge,
  resendUntil,
  verify,
  resend,
  busy,
  onResent,
  onBack,
}: SupportPinFormProps) {
  const { t } = useTranslation("admin");
  const [digits, setDigits] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [start] = useState(Date.now);
  const [elapsed, setElapsed] = useState(0);
  const [gone, setGone] = useState(false);

  const pin = digits.join("");
  const seconds = Math.max(0, challenge.resendAfterSeconds - elapsed);
  const canResend = start + (elapsed + seconds) * 1000 < resendUntil;
  const expired = gone || elapsed >= challenge.expiresInSeconds;

  useEffect(() => {
    const timer = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [start]);

  const submit = async (again: boolean) => {
    if (busy || sending || expired) return;
    if (again ? !canResend || seconds > 0 : pin.length !== 6) return;
    setError("");
    setSending(true);
    try {
      if (again) onResent(await resend(challenge.challengeId));
      else await verify(challenge.challengeId, pin);
    } catch (e) {
      setDigits([]);
      const failure = e instanceof AppError ? e : null;
      if (failure && GONE.includes(failure.code)) setGone(true);
      else
        setError(
          failure?.statusCode === 429
            ? t("pin.errors.wait")
            : failure?.code === ErrorCodes.AUTH_EMAIL_VERIFICATION_PIN_INVALID
              ? t("pin.errors.invalid")
              : t("pin.errors.generic"),
        );
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit(false);
      }}
    >
      <Stack gap="4">
        {expired ? (
          <Text role="alert" color="status.error.fg">
            {t("pin.gone")}
          </Text>
        ) : (
          <>
            <Field label={t("pin.label")}>
              <PinInput
                count={6}
                otp
                autoFocus
                size="lg"
                value={digits}
                disabled={busy || sending}
                onValueChange={(change) => setDigits(change.value)}
                inputProps={{ "aria-label": t("pin.label") }}
              />
            </Field>
            <Text fontSize="sm" color="text.secondary">
              {t("pin.validity", { minutes: challenge.expiresInSeconds / 60 })}
            </Text>
            {error && (
              <Text role="alert" color="status.error.fg">
                {error}
              </Text>
            )}
            <Button
              type="submit"
              loading={busy}
              disabled={sending || pin.length !== 6}
            >
              {t("pin.submit")}
            </Button>
            {canResend ? (
              <Button
                type="button"
                variant="ghost"
                disabled={busy || sending || seconds > 0}
                onClick={() => void submit(true)}
              >
                {seconds ? t("pin.resendIn", { seconds }) : t("pin.resend")}
              </Button>
            ) : (
              <Text fontSize="sm" color="text.secondary">
                {t("pin.noResend")}
              </Text>
            )}
          </>
        )}
        <Button
          type="button"
          variant="plain"
          size="sm"
          disabled={busy || sending}
          onClick={onBack}
        >
          {t("pin.back")}
        </Button>
      </Stack>
    </form>
  );
}
