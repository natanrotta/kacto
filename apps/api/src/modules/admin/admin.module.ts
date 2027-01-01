import type { DependencyContainer } from "tsyringe";
import { env } from "@core/config";
import { DI_TOKENS } from "@core/container/tokens";
import { GoogleIdentityAdapter } from "@integrations/google/google-identity";
import type { GoogleIdentity } from "@modules/auth/domain/provider/google-identity.interface";
import { SupportPinChallenge } from "./application/service/support-pin-challenge";
import type { ISupportPinRepository } from "./domain/repository/support-pin-repository.interface";
import { PrismaSupportPinRepository } from "./infrastructure/repository/prisma-support-pin.repository";

/** DI wiring of the admin panel's sign-in (Google, then the e-mailed PIN). */
export function registerAdminModule(container: DependencyContainer): void {
  container.registerSingleton<ISupportPinRepository>(
    DI_TOKENS.SupportPinRepository,
    PrismaSupportPinRepository,
  );
  container.registerSingleton<SupportPinChallenge>(
    DI_TOKENS.SupportPinChallenge,
    SupportPinChallenge,
  );
  // Its own audience when the panel has a Google client of its own.
  container.registerInstance<GoogleIdentity>(
    DI_TOKENS.AdminGoogleIdentity,
    new GoogleIdentityAdapter(
      env.ADMIN_GOOGLE_CLIENT_ID ?? env.GOOGLE_CLIENT_ID ?? "",
    ),
  );
}
