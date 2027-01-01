import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { JsonWebTokenJwtProvider } from "@core/provider/jwt";
import { PrismaUserRepository } from "@modules/user/infrastructure/repository/prisma-user-repository";
import { noTestDatabase } from "@test/database";
import { AuthProfileBuilder } from "../../application/service/auth-profile.builder";
import { GoogleSignInUseCase } from "../../application/use-case/auth/google-sign-in.use-case";
import { PrismaSessionStore } from "./prisma-session-store";

it.skipIf(noTestDatabase)(
  "provisions the active features on Google signup and reuses the same account on sign-in",
  async () => {
    const sub = randomUUID();
    const email = sub + "@example.org";
    const users = new PrismaUserRepository();
    const sessions = new PrismaSessionStore();
    const jwt = new JsonWebTokenJwtProvider();
    const google = new GoogleSignInUseCase(
      users,
      jwt,
      new AuthProfileBuilder(),
      {
        verify: async () => ({ sub, email, email_verified: true }),
      },
    );
    const signup = await google.execute({ credential: "first" });
    const user = await users.findByGoogleId(sub);
    if (!user) throw new Error("Missing Google user after signup");
    try {
      expect(signup.kind).toBe("sign-up");
      const active = await prisma.feature.findMany({
        where: { active: true },
        select: { key: true },
      });
      const grants = await prisma.account_feature.findMany({
        where: { account_id: user.accountId },
        select: { key: true },
      });
      expect(active.length).toBeGreaterThan(0);
      expect(grants).toEqual(expect.arrayContaining(active));
      const login = await google.execute({ credential: "return" });
      expect(login.kind).toBe("sign-in");
      for (const result of [signup, login]) {
        const { sessionId, userId, tokenVersion } = jwt.verify(result.token);
        expect(userId).toBe(user.id);
        const session = await sessions.read(sessionId!, userId, tokenVersion);
        expect(session?.active?.id).toBe(user.accountId);
        expect(session?.accounts).toHaveLength(1);
      }
    } finally {
      await prisma.account.delete({ where: { id: user.accountId } });
    }
  },
);
