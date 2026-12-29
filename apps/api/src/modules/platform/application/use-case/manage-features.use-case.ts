import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@shared/error";
import { featureSelection } from "../../domain/feature-selection";
import type { IPlatformRepository } from "../../domain/repository/platform-repository.interface";
@injectable()
export class ManageFeaturesUseCase {
  constructor(
    @inject(DI_TOKENS.PlatformRepository)
    private readonly store: IPlatformRepository,
  ) {}
  async execute(
    userId: string,
    accountId: string,
    selection?: string[],
    commit?: { version: number; confirmed: boolean },
  ) {
    return this.store.transaction(userId, accountId, !!commit, async (tx) => {
      if (!tx.operator) throw new ForbiddenError("Platform operator required");
      const account = await tx.read();
      if (!account) throw new NotFoundError("Account unavailable");
      const change = featureSelection(account.keys, selection ?? account.keys);
      if (commit && change.removed.length && !commit.confirmed)
        throw new BadRequestError("Confirm removal");
      if (commit && commit.version !== account.version)
        throw new ConflictError("Reload account features");
      const impact = change.revoked.length
        ? await tx.impact(change.revoked)
        : { affectedMembers: 0, affectedInvitations: 0 };
      const preview = {
        accountId,
        name: account.name,
        version: account.version,
        ...change,
        rollbackKeys: account.previous,
        ...impact,
      };
      if (!commit || (!change.added.length && !change.removed.length))
        return preview;
      if (!(await tx.commit(commit.version, change)))
        throw new ConflictError("Reload account features");
      return {
        ...preview,
        rollbackKeys: change.previous,
        version: commit.version + 1,
      };
    });
  }
}
