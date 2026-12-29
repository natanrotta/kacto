import type { featureSelection } from "../feature-selection";
export type FeatureChange = ReturnType<typeof featureSelection>;
export interface FeatureTransaction {
  operator: boolean;
  read(): Promise<{
    name: string;
    version: number;
    keys: string[];
    previous: string[] | null;
  } | null>;
  impact(
    revoked: string[],
  ): Promise<{ affectedMembers: number; affectedInvitations: number }>;
  commit(version: number, change: FeatureChange): Promise<boolean>;
}
export interface IPlatformRepository {
  transaction<T>(
    userId: string,
    accountId: string,
    write: boolean,
    work: (tx: FeatureTransaction) => Promise<T>,
  ): Promise<T>;
}
