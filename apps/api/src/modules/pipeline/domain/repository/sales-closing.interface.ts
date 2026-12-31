import type { SalesMonthsDTO, SalesAdjustmentDTO } from "@kacto/shared-types";
export type ZoneChange = { actor: string; effectiveMonth: string };
export interface ISalesClosing {
  read(accountId: string): Promise<SalesMonthsDTO>;
  configure(
    accountId: string,
    zone: string,
    change?: ZoneChange,
  ): Promise<void>;
  adjust(
    accountId: string,
    actorId: string,
    data: SalesAdjustmentDTO,
  ): Promise<void>;
}
