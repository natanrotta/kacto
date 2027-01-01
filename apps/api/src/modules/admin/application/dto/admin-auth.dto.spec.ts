import {
  AdminGoogleSignInSchema,
  SupportChallengeSchema,
  SupportVerifySchema,
} from "./admin-auth.dto";

const challengeId = "6f1c1a52-7f0e-4c56-9a0e-0f3b0e6d7a11";

describe("admin sign-in DTOs", () => {
  it("takes a Google credential and nothing else", () => {
    expect(
      AdminGoogleSignInSchema.safeParse({ credential: "jwt" }).success,
    ).toBe(true);
    for (const body of [
      {},
      { credential: "" },
      { credential: "jwt", email: "a@b.c" },
    ])
      expect(AdminGoogleSignInSchema.safeParse(body).success).toBe(false);
  });

  it("takes a challenge id that is a UUID", () => {
    expect(SupportChallengeSchema.safeParse({ challengeId }).success).toBe(
      true,
    );
    for (const body of [
      {},
      { challengeId: "1" },
      { challengeId, userId: "u1" },
    ])
      expect(SupportChallengeSchema.safeParse(body).success).toBe(false);
  });

  it("takes a PIN of exactly six digits", () => {
    expect(
      SupportVerifySchema.safeParse({ challengeId, pin: "012345" }).success,
    ).toBe(true);
    for (const pin of ["12345", "1234567", "12345a", " 12345", 123456])
      expect(SupportVerifySchema.safeParse({ challengeId, pin }).success).toBe(
        false,
      );
    expect(
      SupportVerifySchema.safeParse({
        challengeId,
        pin: "012345",
        remember: true,
      }).success,
    ).toBe(false);
  });
});
