import { inject, injectable } from "tsyringe";
import { z } from "zod";
import {
  PAGE_SIZE,
  type PipelineGroupWithPipelinesDTO,
  type CursorPage,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { BadRequestError, ConflictError } from "@shared/error";
import { cursorScope, scopedCursor } from "@shared/util/page-cursor";
import type { PageQuery } from "@shared/util/created-page";
import type { IPipelineGroupsRepository } from "../../../domain/repository/pipeline-groups-repository.interface";

const anchor = z
  .object({
    revision: z.string().min(1).max(100),
    groupId: z.string().min(1).max(128),
    pipelineId: z.string().min(1).max(128).nullable(),
  })
  .strict();
function decode(value: string) {
  try {
    if (!/^[a-zA-Z0-9_-]{1,980}$/.test(value)) throw new Error();
    return anchor.parse(
      JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
    );
  } catch {
    throw new BadRequestError("Invalid navigation cursor");
  }
}

@injectable()
export class ListPipelineGroupsUseCase {
  constructor(
    @inject(DI_TOKENS.PipelineGroupsRepository)
    private readonly groups: IPipelineGroupsRepository,
  ) {}
  async execute(
    accountId: string,
    {
      cursor,
      limit = PAGE_SIZE,
      search,
    }: PageQuery & { search?: string | undefined } = {},
  ): Promise<CursorPage<PipelineGroupWithPipelinesDTO>> {
    const scope = scopedCursor(
      cursorScope("pipeline-navigation", accountId, search),
    );
    const after = cursor ? decode(scope.decode(cursor)) : undefined;
    if (!after) await this.groups.ensureDefault(accountId);
    const { revision, rows } = await this.groups.navigation(accountId, {
      after,
      take: limit + 1,
      search,
    });
    if (after && (after.revision !== revision || !rows.length))
      throw new ConflictError("Pipeline order changed. Restart pagination.");
    const groups = new Map<string, PipelineGroupWithPipelinesDTO>();
    for (const { group, pipeline } of rows.slice(0, limit)) {
      const entry: PipelineGroupWithPipelinesDTO = groups.get(group.id) ?? {
        ...group,
        pipelines: [],
      };
      if (pipeline) entry.pipelines.push(pipeline);
      groups.set(group.id, entry);
    }
    const last = rows[limit - 1];
    const nextCursor =
      rows.length > limit && last
        ? scope.encode(
            Buffer.from(
              JSON.stringify({
                revision,
                groupId: last.group.id,
                pipelineId: last.pipeline?.id ?? null,
              }),
            ).toString("base64url"),
          )
        : null;
    return {
      items: [...groups.values()],
      meta: { mode: "cursor", limit, nextCursor },
    };
  }
}
