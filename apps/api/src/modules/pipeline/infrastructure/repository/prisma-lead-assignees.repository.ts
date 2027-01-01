import { assigneeRows } from "@core/database/assignee-window";
import type { AssigneeWindow } from "@shared/util/assignee-page";
import { injectable } from "tsyringe";
import type { AssigneeDTO } from "@kacto/shared-types";
import { bulkClient } from "@core/database/transaction";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { AssigneeTarget } from "@modules/activity/domain/value-object/actor";
import type { ILeadAssigneesRepository } from "@modules/pipeline/domain/repository/lead-assignees-repository.interface";
import { userAssignee } from "./user-assignee";

const liveAgents = (accountId: string) => ({
  account_id: accountId,
  active: true,
  deleted_at: null,
});

const liveMembers = (accountId: string) => ({
  account_id: accountId,
  deleted_at: null,
  user: { status: "ACTIVE" as const, deleted_at: null },
});

@injectable()
export class PrismaLeadAssigneesRepository implements ILeadAssigneesRepository {
  async list(
    accountId: string,
    win: AssigneeWindow = { take: 21 },
  ): Promise<AssigneeDTO[]> {
    try {
      const first = assigneeRows(win, "agent", true);
      const agents = first
        ? await prisma.agent.findMany({
            where: { ...liveAgents(accountId), ...first.where },
            take: first.take,
            select: { id: true, name: true, color: true },
            orderBy: [{ name: "asc" }, { id: "asc" }],
          })
        : [];
      const second = assigneeRows(win, "user", false, agents.length);
      const active = liveMembers(accountId);
      const members = second
        ? await prisma.account_membership.findMany({
            where: { ...active, user: { ...active.user, ...second.where } },
            take: second.take,
            select: {
              user: { select: { id: true, name: true, avatar_ref: true } },
            },
            orderBy: [{ user: { name: "asc" } }, { user_id: "asc" }],
          })
        : [];
      return [
        ...agents.map((agent) => ({ type: "agent" as const, ...agent })),
        ...members.map(({ user }) => userAssignee(user)),
      ];
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async isAvailable(
    accountId: string,
    target: NonNullable<AssigneeTarget>,
  ): Promise<boolean> {
    try {
      const count =
        target.type === "agent"
          ? await bulkClient().agent.count({
              where: { ...liveAgents(accountId), id: target.agentId },
            })
          : await bulkClient().account_membership.count({
              where: { ...liveMembers(accountId), user_id: target.userId },
            });
      return count > 0;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
