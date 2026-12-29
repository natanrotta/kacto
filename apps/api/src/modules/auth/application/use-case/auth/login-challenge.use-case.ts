import { inject, injectable } from "tsyringe";
import { SignInUseCase } from "./sign-in.use-case";
import { LoginCode } from "../../service/login-code";
import type { SignInDTO } from "../../dto/auth.dto";
@injectable()
export class LoginChallengeUseCase {
  constructor(
    @inject(SignInUseCase)
    private readonly signIn: Pick<SignInUseCase, "execute" | "issue">,
    @inject(LoginCode)
    private readonly codes: Pick<LoginCode, "send" | "verify" | "resend">,
  ) {}
  async execute(input: SignInDTO) {
    return this.codes.send(await this.signIn.execute(input));
  }
  resend(id: string) {
    return this.codes.resend(id);
  }
  async verify(id: string, code: string) {
    return this.signIn.issue(await this.codes.verify(id, code));
  }
}
