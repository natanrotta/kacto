import { inject, injectable } from "tsyringe";
import { PAGE_SIZE } from "@kacto/shared-types";

import { cursorScope, scopedCursor } from "@shared/util/page-cursor";

import type { PageQuery } from "@shared/util/created-page";

type Query = PageQuery & { id?: string; search?: string; approved?: string };
import { position, encodePosition } from "./template-position";
import { DI_TOKENS } from "@core/container/tokens";
import { OfficialMetaService } from "@modules/whatsapp-official/application/service/official-meta.service";
import type { IMessageTemplatesRepository } from "@modules/whatsapp-official/domain/repository/message-templates-repository.interface";

@injectable()
export class ListTemplatesUseCase {
  constructor(
    @inject(DI_TOKENS.OfficialMetaService)
    private readonly official: OfficialMetaService,
    @inject(DI_TOKENS.MessageTemplatesRepository)
    private readonly templates: IMessageTemplatesRepository,
  ) {}

  async execute(
    accountId: string,
    deviceId: string,
    { id, search, cursor, approved, limit = PAGE_SIZE }: Query = {},
  ) {
    const { officialAccountId } = await this.official.credentials(
      accountId,
      deviceId,
    );
    const scope = scopedCursor(
      cursorScope(
        "templates",
        accountId,
        deviceId,
        officialAccountId,
        search,
        approved,
      ),
    );
    const [rows, sync] = await Promise.all([
      this.templates.list(officialAccountId, {
        take: id ? 1 : limit + 1,
        id,
        approved: approved === "true",
        search,
        ...(cursor && { after: position(scope.decode(cursor)) }),
      }),
      cursor || id || approved === "true"
        ? null
        : this.templates.lastSync(officialAccountId),
    ]);
    const items = rows.slice(0, limit).map((row) => row.toJSON());
    const last = items.at(-1);
    const nextCursor =
      last && rows.length > limit ? scope.encode(encodePosition(last)) : null;
    return {
      items,
      meta: { mode: "cursor" as const, limit, nextCursor },
      sync,
    };
  }
}
