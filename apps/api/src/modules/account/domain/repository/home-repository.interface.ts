import type {
  DeviceType,
  HomeFilters,
  HomeOverviewDTO,
} from "@kacto/shared-types";

export interface HomePeriod {
  now: Date;
  from: Date;
  to: Date;
  timeZone: string;
  days: string[];
}

export interface IHomeRepository {
  period(
    timeZone: string,
    now: Date,
    filters?: HomeFilters,
  ): Promise<HomePeriod>;
  contacts(
    accountId: string,
    period: HomePeriod,
  ): Promise<NonNullable<HomeOverviewDTO["contacts"]>>;
  pipeline(
    accountId: string,
    period: HomePeriod,
    filters?: HomeFilters,
  ): Promise<NonNullable<HomeOverviewDTO["pipeline"]>>;
  email(
    accountId: string,
    period: HomePeriod,
  ): Promise<NonNullable<HomeOverviewDTO["email"]>>;
  campaigns(
    accountId: string,
    now: Date,
  ): Promise<NonNullable<HomeOverviewDTO["campaigns"]>>;
  ai(
    accountId: string,
    period: HomePeriod,
    agentId?: string,
  ): Promise<NonNullable<HomeOverviewDTO["ai"]>>;
  devices(
    accountId: string,
    types: DeviceType[],
  ): Promise<NonNullable<HomeOverviewDTO["devices"]>>;
  approvedTemplates(accountId: string): Promise<number>;
}
