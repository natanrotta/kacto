import type { MailIntent } from "@shared/provider/mail-provider.interface";
export interface ChallengeSubject {
  userId: string;
  version: number;
}
export interface LoginChallengeStore {
  issue(
    subject: ChallengeSubject,
    id: string,
    hash: string,
    resend: boolean,
    intent?: MailIntent,
  ): Promise<Date>;
  deliveryFailed(id: string, hash: string): Promise<void>;
  subject(id: string): Promise<ChallengeSubject | null>;
  consume(id: string, hash: string): Promise<ChallengeSubject | null>;
}
