import { inject, injectable } from "tsyringe";
import { cursorScope, scopedCursor } from "@shared/util/page-cursor";
import {
  decodeLabelCursor,
  encodeLabelCursor,
} from "@shared/util/label-cursor";
import type { PageQuery } from "@shared/util/created-page";
import {
  PAGE_SIZE,
  type CursorPage,
  type CustomFieldTemplateDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { ICustomFieldTemplatesRepository } from "@modules/custom-fields/domain/repository/custom-field-templates-repository.interface";

@injectable()
export class ListCustomFieldTemplatesUseCase {
  constructor(
    @inject(DI_TOKENS.CustomFieldTemplatesRepository)
    private readonly templates: ICustomFieldTemplatesRepository,
  ) {}

  async execute(
    accountId: string,
    {
      cursor,
      limit = PAGE_SIZE,
      state,
      include,
      search,
    }: PageQuery & {
      state?: "active" | "archived" | undefined;
      search?: string | undefined;
      include?: string[] | undefined;
    } = {},
  ): Promise<CursorPage<CustomFieldTemplateDTO>> {
    const position = scopedCursor(
      cursorScope("custom-field-templates", accountId, state, search, include),
    );
    const templates = await this.templates.list(accountId, {
      take: limit + 1,
      state,
      include,
      search,
      after: cursor ? decodeLabelCursor(position.decode(cursor)) : undefined,
    });
    const items = templates.slice(0, limit).map((t) => t.toJSON());
    const last = items.at(-1);
    return {
      items,
      meta: {
        mode: "cursor",
        limit,
        nextCursor:
          last && templates.length > limit
            ? position.encode(
                encodeLabelCursor({ label: last.name, id: last.id }),
              )
            : null,
      },
    };
  }
}
