import { inject, injectable } from "tsyringe";
import type { SiteLeadDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { ISiteLeadRepository } from "../../domain/repository/site-lead-repository.interface";

@injectable()
export class JoinWaitlistUseCase {
  constructor(
    @inject(DI_TOKENS.SiteLeadRepository)
    private readonly leads: Pick<ISiteLeadRepository, "addOnce">,
  ) {}

  async execute({ website, ...lead }: SiteLeadDTO): Promise<void> {
    if (website) return;
    await this.leads.addOnce(lead);
  }
}
