import { inject, injectable } from "tsyringe";
import type { AdminUserDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { UnauthorizedError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import type { IUserRepository } from "@modules/user/domain/repository/user-repository.interface";
import { toAdminUser } from "../service/admin-session";

@injectable()
export class GetAdminMeUseCase {
  constructor(
    @inject(DI_TOKENS.UserRepository) private readonly users: IUserRepository,
  ) {}

  async execute(userId: string): Promise<AdminUserDTO> {
    const user = await this.users.findById(userId);
    if (!user?.isSupport || !user.isActive)
      throw new UnauthorizedError(
        "Support session ended",
        undefined,
        ErrorCodes.AUTH_TOKEN_REVOKED,
      );
    return toAdminUser(user);
  }
}
