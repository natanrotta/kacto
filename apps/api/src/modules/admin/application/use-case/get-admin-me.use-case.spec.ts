import { makeUser } from "@test/factories";
import { mockUserRepository } from "@test/mocks";
import { ErrorCodes } from "@shared/error/error-codes";
import { GetAdminMeUseCase } from "./get-admin-me.use-case";

describe("GetAdminMeUseCase", () => {
  it("returns the support user without any credential field", async () => {
    const users = mockUserRepository();
    const user = makeUser({ googleId: "google-1", isSupport: true });
    users.findById.mockResolvedValue(user);
    await expect(
      new GetAdminMeUseCase(users).execute(user.id),
    ).resolves.toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      isSupport: true,
    });
  });

  it.each([
    ["a removed user", null],
    ["a user without the role", makeUser()],
    ["a pending user", makeUser({ isSupport: true, status: "PENDING" })],
  ])("ends the session of %s", async (_name, user) => {
    const users = mockUserRepository();
    users.findById.mockResolvedValue(user);
    await expect(
      new GetAdminMeUseCase(users).execute("u1"),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: ErrorCodes.AUTH_TOKEN_REVOKED,
    });
  });
});
