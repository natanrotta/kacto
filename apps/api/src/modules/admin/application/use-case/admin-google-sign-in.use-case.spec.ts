import { makeUser } from "@test/factories";
import { mockUserRepository } from "@test/mocks";
import { ErrorCodes } from "@shared/error/error-codes";
import type { SupportPinChallenge } from "../service/support-pin-challenge";
import { AdminGoogleSignInUseCase } from "./admin-google-sign-in.use-case";

const challenge = {
  challengeId: "c1",
  maskedEmail: "a***@kacto.digital",
  expiresInSeconds: 300,
  resendAfterSeconds: 60,
};
const identity = {
  sub: "google-1",
  email: "ana@kacto.digital",
  email_verified: true,
};

function setup() {
  const users = mockUserRepository();
  const google = { verify: vi.fn().mockResolvedValue(identity) };
  const challenges = { send: vi.fn().mockResolvedValue(challenge) };
  const sut = new AdminGoogleSignInUseCase(
    users,
    google,
    challenges as unknown as SupportPinChallenge,
  );
  return { users, google, challenges, sut };
}

describe("AdminGoogleSignInUseCase", () => {
  it("sends the PIN to a support user found by the Google subject", async () => {
    const { users, google, challenges, sut } = setup();
    const user = makeUser({ googleId: "google-1", isSupport: true });
    users.findByGoogleId.mockResolvedValue(user);

    await expect(sut.execute({ credential: "jwt" })).resolves.toBe(challenge);

    expect(google.verify).toHaveBeenCalledWith("jwt");
    expect(users.findByGoogleId).toHaveBeenCalledWith("google-1");
    expect(challenges.send).toHaveBeenCalledWith(user);
    // Never matched by e-mail and never provisioned.
    expect(users.findByEmail).not.toHaveBeenCalled();
    expect(users.linkGoogleId).not.toHaveBeenCalled();
    expect(users.signUpTransaction).not.toHaveBeenCalled();
  });

  it.each([
    ["nobody", null],
    ["a customer", makeUser({ googleId: "google-1" })],
    [
      "a pending support user",
      makeUser({ googleId: "google-1", isSupport: true, status: "PENDING" }),
    ],
    [
      "a removed support user",
      makeUser({
        googleId: "google-1",
        isSupport: true,
        deletedAt: new Date(),
      }),
    ],
  ])("answers the same 403 for %s", async (_name, user) => {
    const { users, challenges, sut } = setup();
    users.findByGoogleId.mockResolvedValue(user);
    await expect(sut.execute({ credential: "jwt" })).rejects.toMatchObject({
      statusCode: 403,
      code: ErrorCodes.AUTH_INSUFFICIENT_ROLE,
      message: "Support access required",
    });
    expect(challenges.send).not.toHaveBeenCalled();
  });

  it.each([
    ["a rejected credential", () => Promise.reject(new Error("bad token"))],
    [
      "an unverified address",
      () => Promise.resolve({ ...identity, email_verified: false }),
    ],
    [
      "a payload without an e-mail",
      () => Promise.resolve({ sub: "google-1", email_verified: true }),
    ],
    ["no payload", () => Promise.resolve(undefined)],
  ])("refuses %s before looking anyone up", async (_name, verify) => {
    const { users, google, sut } = setup();
    google.verify.mockImplementation(verify);
    await expect(sut.execute({ credential: "jwt" })).rejects.toMatchObject({
      statusCode: 401,
      code: ErrorCodes.AUTH_GOOGLE_TOKEN_INVALID,
    });
    expect(users.findByGoogleId).not.toHaveBeenCalled();
  });
});
