import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import {
  SUPPORT_PIN_ATTEMPTS,
  SUPPORT_PIN_COOLDOWN,
  SUPPORT_PIN_FAILURES,
  SUPPORT_PIN_LOCK_MINUTES,
  SUPPORT_PIN_MINUTES,
} from "../../constant/support-pin";
import type {
  ISupportPinRepository,
  SupportPin,
  SupportPinOwner,
} from "../../domain/repository/support-pin-repository.interface";

// `expires_at` minus the PIN's lifetime is the last send: a row that still
// expires later than this was sent less than a cooldown ago.
const COOLDOWN_EDGE = SUPPORT_PIN_MINUTES * 60 - SUPPORT_PIN_COOLDOWN;

@injectable()
export class PrismaSupportPinRepository implements ISupportPinRepository {
  async replace(pin: SupportPin, previous?: string): Promise<boolean> {
    try {
      // `created_at` is the time of the Google step: a resend only counts
      // during its first minutes, and never changes it.
      if (previous) {
        const changed = await prisma.$executeRaw`
          UPDATE support_login_pin
          SET challenge_id = ${pin.challengeId}, pin_hash = ${pin.pinHash}, attempts = 0,
              expires_at = now() + ${SUPPORT_PIN_MINUTES} * interval '1 minute'
          WHERE user_id = ${pin.userId} AND challenge_id = ${previous}
            AND binding = ${pin.binding} AND pin_hash <> '' AND expires_at > now()
            AND created_at > now() - ${SUPPORT_PIN_MINUTES} * interval '1 minute'
            AND (locked_until IS NULL OR locked_until <= now())
            AND expires_at <= now() + ${COOLDOWN_EDGE} * interval '1 second'`;
        return changed === 1;
      }
      const changed = await prisma.$executeRaw`
        INSERT INTO support_login_pin (user_id, challenge_id, binding, pin_hash, expires_at)
        VALUES (${pin.userId}, ${pin.challengeId}, ${pin.binding}, ${pin.pinHash},
                now() + ${SUPPORT_PIN_MINUTES} * interval '1 minute')
        ON CONFLICT (user_id) DO UPDATE
        SET challenge_id = EXCLUDED.challenge_id, binding = EXCLUDED.binding,
            pin_hash = EXCLUDED.pin_hash, created_at = now(),
            expires_at = EXCLUDED.expires_at, attempts = 0
        WHERE support_login_pin.expires_at <= now() + ${COOLDOWN_EDGE} * interval '1 second'
          AND (support_login_pin.locked_until IS NULL OR support_login_pin.locked_until <= now())`;
      return changed === 1;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async find(challengeId: string): Promise<SupportPinOwner | null> {
    try {
      const row = await prisma.support_login_pin.findFirst({
        where: {
          challenge_id: challengeId,
          expires_at: { gt: new Date() },
          pin_hash: { not: "" },
        },
        select: { user_id: true, binding: true },
      });
      return row ? { userId: row.user_id, binding: row.binding } : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async consume(challengeId: string, pinHash: string): Promise<boolean> {
    try {
      // One conditional write: concurrent guesses queue on the row, each one
      // counts, and a match empties the digest so the PIN cannot be used twice.
      // Wrong guesses add up across PINs and lock the user's sign-in at the cap.
      const rows = await prisma.$queryRaw<{ accepted: boolean }[]>`
        UPDATE support_login_pin
        SET attempts = attempts + 1,
            pin_hash = CASE WHEN pin_hash = ${pinHash} THEN '' ELSE pin_hash END,
            failures = CASE WHEN pin_hash = ${pinHash} OR failures + 1 >= ${SUPPORT_PIN_FAILURES}
                            THEN 0 ELSE failures + 1 END,
            locked_until = CASE WHEN pin_hash <> ${pinHash} AND failures + 1 >= ${SUPPORT_PIN_FAILURES}
                                THEN now() + ${SUPPORT_PIN_LOCK_MINUTES} * interval '1 minute'
                                ELSE locked_until END
        WHERE challenge_id = ${challengeId} AND pin_hash <> ''
          AND expires_at > clock_timestamp() AND attempts < ${SUPPORT_PIN_ATTEMPTS}
          AND (locked_until IS NULL OR locked_until <= clock_timestamp())
        RETURNING pin_hash = '' AS accepted`;
      return rows[0]?.accepted === true;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async discard(challengeId: string): Promise<void> {
    try {
      // The row stays: it carries the user's failures and lock. Emptied and
      // expired, it answers no guess and lets the next send through.
      await prisma.$executeRaw`
        UPDATE support_login_pin SET pin_hash = '', expires_at = now()
        WHERE challenge_id = ${challengeId}`;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
