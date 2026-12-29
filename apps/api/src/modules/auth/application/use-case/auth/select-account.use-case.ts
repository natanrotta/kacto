import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { UnauthorizedError } from "@shared/error";
import type { SessionStore } from "../../../domain/repository/session-store";
@injectable()
export class SelectAccountUseCase {
  constructor(
    @inject(DI_TOKENS.SessionStore)
    private readonly sessions: Pick<SessionStore, "select">,
  ) {}
  async execute(
    sessionId: string | undefined,
    userId: string,
    accountId: string,
  ) {
    if (
      !sessionId ||
      !(await this.sessions.select(sessionId, userId, accountId))
    )
      throw new UnauthorizedError("Invalid account");
  }
}
