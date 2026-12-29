import { OAuth2Client } from "google-auth-library";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { GoogleIdentity } from "@modules/auth/domain/provider/google-identity.interface";
@injectable()
export class GoogleIdentityAdapter implements GoogleIdentity {
  private readonly client: OAuth2Client;
  constructor(
    @inject(DI_TOKENS.GoogleClientId) private readonly audience: string,
  ) {
    this.client = new OAuth2Client(audience);
  }
  async verify(credential: string) {
    const ticket = await this.client.verifyIdToken({
      idToken: credential,
      audience: this.audience,
    });
    return ticket.getPayload();
  }
}
