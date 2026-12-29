import { LoginChallengeUseCase } from "./login-challenge.use-case";
import { makeUser } from "@modules/user/test/user.factory";
it("issues no session until the challenge succeeds", async () => {
  const user = makeUser();
  const signIn = { execute: vi.fn().mockResolvedValue(user), issue: vi.fn() };
  const codes = {
    send: vi.fn(),
    resend: vi.fn(),
    verify: vi
      .fn()
      .mockRejectedValueOnce(new Error("expired"))
      .mockResolvedValueOnce(user),
  };
  const login = new LoginChallengeUseCase(signIn, codes);
  await login.execute({ email: user.email, password: "sample" });
  expect(codes.send).toHaveBeenCalledWith(user);
  await login.resend("id");
  expect(codes.resend).toHaveBeenCalledWith("id");
  await expect(login.verify("id", "invalid")).rejects.toThrow("expired");
  expect(signIn.issue).not.toHaveBeenCalled();
  await login.verify("id", "valid");
  expect(signIn.issue).toHaveBeenCalledExactlyOnceWith(user);
});
