import type { Request, Response } from "express";
import { operationCommand } from "../../application/dto/operation.dto";
import { operationRequest } from "../repository/operation.repository";
export async function operationController(req: Request, res: Response) {
  const { userId, accountId, active } = req.auth;
  const data = await operationRequest(
    { userId, accountId, features: active!.features },
    operationCommand.parse(req.body),
  );
  return res.status(200).json({ ok: true, data });
}
