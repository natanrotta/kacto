import type { Request, Response } from "express";
import { container } from "tsyringe";
import type {
  AdminSessionDTO,
  ApiSuccessResponse,
  SupportChallengeDTO,
} from "@kacto/shared-types";
import {
  clearSupportCookie,
  setSupportCookie,
} from "@core/http/helpers/auth-cookies";
import { AdminGoogleSignInUseCase } from "../../application/use-case/admin-google-sign-in.use-case";
import { GetAdminMeUseCase } from "../../application/use-case/get-admin-me.use-case";
import { ResendSupportPinUseCase } from "../../application/use-case/resend-support-pin.use-case";
import { VerifySupportPinUseCase } from "../../application/use-case/verify-support-pin.use-case";

const ok = <T>(res: Response, data: T): Response =>
  res.status(200).json({ ok: true, data } satisfies ApiSuccessResponse<T>);

export class AdminAuthController {
  async googleSignIn(req: Request, res: Response): Promise<Response> {
    const data: SupportChallengeDTO = await container
      .resolve(AdminGoogleSignInUseCase)
      .execute(req.body);
    return ok(res, data);
  }

  async resendPin(req: Request, res: Response): Promise<Response> {
    const data: SupportChallengeDTO = await container
      .resolve(ResendSupportPinUseCase)
      .execute(req.body);
    return ok(res, data);
  }

  async verifyPin(req: Request, res: Response): Promise<Response> {
    const { token, ...session } = await container
      .resolve(VerifySupportPinUseCase)
      .execute(req.body);
    // The token leaves in the HttpOnly cookie only, never in the body.
    setSupportCookie(res, token, new Date(session.expiresAt));
    return ok<AdminSessionDTO>(res, session);
  }

  async me(req: Request, res: Response): Promise<Response> {
    const user = await container
      .resolve(GetAdminMeUseCase)
      .execute(req.adminAuth!.userId);
    return ok<AdminSessionDTO>(res, {
      user,
      ...(res.locals["supportSession"] as Pick<
        AdminSessionDTO,
        "csrfToken" | "expiresAt"
      >),
    });
  }

  async signOut(_req: Request, res: Response): Promise<Response> {
    clearSupportCookie(res);
    return ok(res, null);
  }
}
