import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ILoggerProvider } from "@shared/provider";
import type {
  ISiteLeadRepository,
  SiteLeadList,
} from "../../domain/repository/site-lead-repository.interface";
import type { ListSiteLeadsDTO } from "../dto/list-site-leads.dto";

/** The waitlist as the admin panel reads it. */
@injectable()
export class ListSiteLeadsUseCase {
  constructor(
    @inject(DI_TOKENS.SiteLeadRepository)
    private readonly leads: Pick<ISiteLeadRepository, "list">,
    @inject(DI_TOKENS.LoggerProvider) private readonly logger: ILoggerProvider,
  ) {}

  async execute(
    actorId: string,
    query: ListSiteLeadsDTO,
  ): Promise<SiteLeadList> {
    const list = await this.leads.list(query);
    // Who read personal data, and how much; never the search or the rows.
    this.logger.info(
      {
        actorId,
        page: query.page,
        searched: Boolean(query.search),
        returned: list.data.length,
      },
      "Support admin read the site waitlist",
    );
    return list;
  }
}
