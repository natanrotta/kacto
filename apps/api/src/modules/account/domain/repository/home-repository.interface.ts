import type { DeviceType, HomeOverviewDTO } from "@pingo/shared-types";

export interface HomePeriod {
  from: Date;
  to: Date;
  timeZone: string;
  days: string[];
}

export interface IHomeRepository {
  period(timeZone: string, now: Date): Promise<HomePeriod>;
  contacts(
    accountId: string,
    period: HomePeriod,
  ): Promise<NonNullable<HomeOverviewDTO["contacts"]>>;
  pipeline(
    accountId: string,
    period: HomePeriod,
  ): Promise<NonNullable<HomeOverviewDTO["pipeline"]>>;
  email(
    accountId: string,
    period: HomePeriod,
  ): Promise<NonNullable<HomeOverviewDTO["email"]>>;
  devices(
    accountId: string,
    types: DeviceType[],
  ): Promise<NonNullable<HomeOverviewDTO["devices"]>>;
  approvedTemplates(accountId: string): Promise<number>;
}
