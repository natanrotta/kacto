import { inject, injectable } from "tsyringe";
import type { MarketplacePartDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import { lostReasonPart } from "@modules/marketplace/domain/value-object/marketplace-model";
import type { ILostReasonsRepository } from "@modules/pipeline/domain/repository/lost-reasons-repository.interface";

/** The lost reasons of a model over the ones the account has. */
@injectable()
export class LostReasonPartsService {
  constructor(
    @inject(DI_TOKENS.LostReasonsRepository)
    private readonly reasons: ILostReasonsRepository,
  ) {}

  async plan(
    accountId: string,
    labels: string[],
  ): Promise<MarketplacePartDTO[]> {
    const existing = new Map(
      (await this.reasons.findByLabels(accountId, labels)).map(({ label }) => [
        lostReasonPart(label),
        label,
      ]),
    );
    return labels.map((label) => {
      const key = lostReasonPart(label);
      const found = existing.get(key);
      return {
        key,
        type: "lostReason",
        label: found ?? label,
        isNew: found === undefined,
      };
    });
  }

  async apply(accountId: string, labels: string[]): Promise<AppliedPart[]> {
    const done = new Map(
      (await this.reasons.findOrCreateByLabels(accountId, labels)).map(
        (each) => [lostReasonPart(each.reason.label), each],
      ),
    );
    return labels.flatMap((wanted) => {
      const key = lostReasonPart(wanted);
      const found = done.get(key);
      if (!found) return [];
      const { id, label } = found.reason;
      return [{ key, type: "lostReason", label, isNew: found.created, id }];
    });
  }
}
