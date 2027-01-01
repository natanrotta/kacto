import { makeUser } from "@test/factories";
import { mockJwtProvider, mockUserRepository } from "@test/mocks";
import { ErrorCodes } from "@shared/error/error-codes";
import type { ILoggerProvider } from "@shared/provider";
import { supportIdentity } from "@shared/util/support-identity";
import type { SupportPinChallenge } from "../service/support-pin-challenge";
import { VerifySupportPinUseCase } from "./verify-support-pin.use-case";

const expiresAt = new Date("2030-01-01T00:00:00Z");

function setup() {
  const user = makeUser({ googleId: "google-1", isSupport: true });
  const users = mockUserRepository();
  users.findById.mockResolvedValue(user);
  const jwt = mockJwtProvider();
  jwt.signScoped.mockReturnValue({ token: "support-jwt", expiresAt });
  const challenges = {
    findHolder: vi.fn().mockResolvedValue(user),
    consume: vi.fn().mockResolvedValue(true),
    hasSameIdentity: vi.fn().mockReturnValue(true),
  };
  const logger = { info: vi.fn(), warn: vi.fn() };
  const sut = new VerifySupportPinUseCase(
    users,
    jwt,
    challenges as unknown as SupportPinChallenge,
    logger as unknown as ILoggerProvider,
  );
  return { user, users, jwt, challenges, logger, sut };
}
const input = { challengeId: "c1", pin: "123456" };

describe("VerifySupportPinUseCase", () => {
  it("opens a one-hour support session bound to the Google identity", async () => {
    const { user, jwt, challenges, logger, sut } = setup();

    const session = await sut.execute(input);

    expect(challenges.consume).toHaveBeenCalledWith("c1", "123456");
    const [payload, scope, ttl] = jwt.signScoped.mock.calls[0]!;
    expect(scope).toBe("support:pin");
    expect(ttl).toBe(3600);
    expect(payload).toEqual({
      sessionId: session.csrfToken,
      supportIdentity: supportIdentity("google-1"),
      userId: user.id,
      tokenVersion: user.tokenVersion,
    });
    expect(session).toEqual({
      token: "support-jwt",
      csrfToken: expect.stringMatching(/^[0-9a-f-]{36}$/),
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        isSupport: true,
      },
    });
    expect(logger.info).toHaveBeenCalledWith(
      { userId: user.id },
      "Support admin signed in",
    );
  });

  it("refuses a wrong, used or exhausted PIN", async () => {
    const { jwt, challenges, sut } = setup();
    challenges.consume.mockResolvedValue(false);
    await expect(sut.execute(input)).rejects.toMatchObject({
      statusCode: 400,
      code: ErrorCodes.AUTH_EMAIL_VERIFICATION_PIN_INVALID,
    });
    expect(jwt.signScoped).not.toHaveBeenCalled();
  });

  it.each([
    ["removed", () => null],
    [
      "without the role",
      (id: string) => makeUser({ id, googleId: "google-1" }),
    ],
    [
      "blocked",
      (id: string) =>
        makeUser({
          id,
          googleId: "google-1",
          isSupport: true,
          status: "PENDING",
        }),
    ],
    ["unlinked from Google", (id: string) => makeUser({ id, isSupport: true })],
  ])(
    "issues nothing to a user %s while the PIN was checked",
    async (_name, latest) => {
      const { user, users, jwt, sut } = setup();
      users.findById.mockResolvedValue(latest(user.id));
      await expect(sut.execute(input)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.AUTH_TOKEN_REVOKED,
      });
      expect(jwt.signScoped).not.toHaveBeenCalled();
    },
  );

  it("issues nothing when the identity changed while the PIN was checked", async () => {
    const { jwt, challenges, sut } = setup();
    challenges.hasSameIdentity.mockReturnValue(false);
    await expect(sut.execute(input)).rejects.toMatchObject({
      code: ErrorCodes.AUTH_TOKEN_REVOKED,
    });
    expect(jwt.signScoped).not.toHaveBeenCalled();
  });
});
