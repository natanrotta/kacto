import type { MailIntent } from "@shared/provider/mail-provider.interface";
import type { Actor, Invite } from "../invitation";
export type TeamPage = {
  member?: string;
  limit?: number;
  invitation?: string;
  search?: string;
};
type Grants = { role: Invite["role"]; features: { key: string }[]; id: string };
export interface ITeamRepository {
  preview(
    userId: string,
    token: string,
  ): Promise<{ name: string; role: Invite["role"] }>;
  accept(userId: string, token: string): Promise<{ accountId: string }>;
  list(
    actor: Actor,
    after: TeamPage,
  ): Promise<{
    members: (Grants & {
      is_owner: boolean;
      user: { name: string; email: string };
    })[];
    invitations: (Grants & { email: string; expires_at: Date })[];
    next: { member: string; invitation?: string | undefined } | null;
  }>;
  invite(
    actor: Actor,
    input: Invite,
    token: string,
    intent?: MailIntent,
  ): Promise<void>;
  deliveryFailed(token: string): Promise<void>;
  revoke(actor: Actor, id: string): Promise<void>;
  change(
    actor: Actor,
    id: string,
    action: "REMOVE" | "TRANSFER" | "UPDATE",
    role: Invite["role"],
    grants: string[],
  ): Promise<void>;
}
