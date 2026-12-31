import type { SalesMonthsDTO, SalesAdjustmentDTO } from "@kacto/shared-types";
export interface ISalesClosing {
  read(accountId: string): Promise<SalesMonthsDTO>;
  configure(accountId: string, zone: string): Promise<void>;
  adjust(
    accountId: string,
    actorId: string,
    data: SalesAdjustmentDTO,
  ): Promise<void>;
}
