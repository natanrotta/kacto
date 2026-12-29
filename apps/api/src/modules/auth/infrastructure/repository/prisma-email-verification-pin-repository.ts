import { TooManyRequestsError, ErrorCodes } from "@shared/error";
import { storeMail } from "@core/database/mail-outbox";
import { BadRequestError } from "@shared/error";
import { injectable } from "tsyringe";
import {
  IEmailVerificationPinRepository,
  CreateEmailVerificationPinData,
  EmailVerificationPin,
} from "@modules/auth/domain/repository/email-verification-pin-repository.interface";
import { deleteInBatches } from "@core/database/delete-in-batches";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { email_verification_pin as PrismaEmailVerificationPin } from "@generated/prisma/client";

@injectable()
export class PrismaEmailVerificationPinRepository implements IEmailVerificationPinRepository {
  private toEntity(data: PrismaEmailVerificationPin): EmailVerificationPin {
    return {
      id: data.id,
      userId: data.user_id,
      pinHash: data.pin_hash,
      expiresAt: data.expires_at,
      attempts: data.attempts,
      usedAt: data.used_at,
      createdAt: data.created_at,
    };
  }

  async create(
    data: CreateEmailVerificationPinData,
  ): Promise<EmailVerificationPin> {
    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "user" WHERE id=${data.userId} FOR UPDATE`;
        // Both requests can pass the preflight before the first transaction commits.
        if (data.cooldownSeconds) {
          const now = Date.now();
          const fresh = await tx.email_verification_pin.findFirst({
            where: {
              user_id: data.userId,
              used_at: null,
              expires_at: { gt: new Date(now) },
              created_at: { gt: new Date(now - data.cooldownSeconds * 1000) },
            },
            select: { created_at: true },
            orderBy: { created_at: "desc" },
          });
          if (fresh)
            throw new TooManyRequestsError(
              "Verification code just issued",
              {
                retryAfter: Math.ceil(
                  data.cooldownSeconds -
                    (now - fresh.created_at.getTime()) / 1000,
                ),
              },
              ErrorCodes.AUTH_EMAIL_VERIFICATION_RATE_LIMITED,
            );
        }
        await tx.email_verification_pin.deleteMany({
          where: { user_id: data.userId, used_at: null },
        });
        const created = await tx.email_verification_pin.create({
          data: {
            user_id: data.userId,
            pin_hash: data.pinHash,
            expires_at: data.expiresAt,
          },
        });
        await storeMail(
          tx,
          "verification",
          created.id,
          created.expires_at,
          data.intent,
        );
        return this.toEntity(created);
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findActiveByUserId(
    userId: string,
  ): Promise<EmailVerificationPin | null> {
    try {
      // "Active" = unused AND not yet expired. Filtering expiry at the DB
      // level keeps the repository contract honest (an expired row is not
      // active) and means the send-cooldown / verify callers never reason
      // about stale rows. The application-layer expiry check downstream is
      // kept as defence-in-depth.
      const found = await prisma.email_verification_pin.findFirst({
        where: {
          user_id: userId,
          used_at: null,
          expires_at: { gt: new Date() },
        },
        orderBy: { created_at: "desc" },
      });
      return found ? this.toEntity(found) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async incrementAttempts(id: string): Promise<number> {
    try {
      const updated = await prisma.email_verification_pin.update({
        where: { id },
        data: { attempts: { increment: 1 } },
      });
      return updated.attempts;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async markAsUsed(id: string): Promise<void> {
    try {
      const result = await prisma.email_verification_pin.updateMany({
        where: { id, used_at: null, expires_at: { gt: new Date() } },
        data: { used_at: new Date() },
      });
      if (!result.count) throw new BadRequestError("Verification code expired");
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async deleteUnusedForUser(userId: string): Promise<void> {
    try {
      await prisma.email_verification_pin.deleteMany({
        where: { user_id: userId, used_at: null },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async purgeExpired(before: Date): Promise<number> {
    try {
      return await deleteInBatches((limit) =>
        prisma.email_verification_pin.deleteMany({
          where: { expires_at: { lt: before } },
          limit,
        }),
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
