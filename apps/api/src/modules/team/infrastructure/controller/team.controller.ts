import type { Request, Response } from "express";
import { container } from "tsyringe";
import { PreviewInvitationUseCase } from "../../application/use-case/preview-invitation.use-case";
import { AcceptInvitationUseCase } from "../../application/use-case/accept-invitation.use-case";
import { ListTeamUseCase } from "../../application/use-case/list-team.use-case";
import { SendInvitationUseCase } from "../../application/use-case/send-invitation.use-case";
import { RevokeInvitationUseCase } from "../../application/use-case/revoke-invitation.use-case";
import { ChangeMemberUseCase } from "../../application/use-case/change-member.use-case";
export class TeamController {
  async preview(req: Request, res: Response) {
    const data = await container
      .resolve(PreviewInvitationUseCase)
      .execute(req.auth.userId, req.body.token);
    return res.json({ ok: true, data });
  }
  async accept(req: Request, res: Response) {
    const data = await container
      .resolve(AcceptInvitationUseCase)
      .execute(req.auth.userId, req.body.token);
    return res.json({ ok: true, data });
  }
  async list(req: Request, res: Response) {
    const data = await container
      .resolve(ListTeamUseCase)
      .execute(req.auth, req.method === "POST" ? req.body : req.query);
    return res.json({ ok: true, data });
  }
  async invite(req: Request, res: Response) {
    await container.resolve(SendInvitationUseCase).execute(req.auth, req.body);
    return res.status(204).end();
  }
  async revoke(req: Request, res: Response) {
    await container
      .resolve(RevokeInvitationUseCase)
      .execute(req.auth, String(req.params["id"]));
    return res.status(204).end();
  }
  async change(req: Request, res: Response) {
    await container
      .resolve(ChangeMemberUseCase)
      .execute(
        req.auth,
        String(req.params["id"]),
        req.body.action,
        req.body.role,
        req.body.features,
      );
    return res.status(204).end();
  }
}
