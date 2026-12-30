import { Prisma } from "@generated/prisma/client";
import { bounded } from "@core/database/bounded-read";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type {
  NavigationResult,
  NavigationRow,
  NavigationWindow,
} from "../../domain/repository/pipeline-groups-repository.interface";

// One snapshot for both the ordering fingerprint and the page. Ignore deal
// counters: a new deal does not move a pipeline. Empty groups occupy one row.
export async function readNavigation(
  accountId: string,
  { take, after, search }: NavigationWindow,
): Promise<NavigationResult> {
  try {
    const seek = after
      ? Prisma.sql`
    JOIN catalog a ON a.gid=${after.groupId} AND a.pid IS NOT DISTINCT FROM ${after.pipelineId}::text
    WHERE (c.secondary,c.gpos,c.gc,c.gid,c.ppos,c.pc,c.pid)
       > (a.secondary,a.gpos,a.gc,a.gid,a.ppos,a.pc,a.pid)
  `
      : Prisma.empty;
    const page = await bounded(
      (tx) => tx.$queryRaw<{ revision: string; entry: NavigationRow | null }[]>`
    WITH catalog AS NOT MATERIALIZED (
      SELECT g.id gid, g.name gname,g.color,g.emoji,NOT g.is_default secondary,
             g.position gpos,g.created_at gc,p.id pid,p.name pname,p.position ppos,p.created_at pc
      FROM pipeline_group g LEFT JOIN pipeline p ON p.group_id=g.id AND p.account_id=g.account_id AND p.deleted_at IS NULL
      WHERE g.deleted_at IS NULL AND g.account_id=${accountId}
      ${search ? Prisma.sql`AND (strpos(lower(g.name),lower(${search}))>0 OR strpos(lower(p.name),lower(${search}))>0)` : Prisma.empty}
    ), stamp AS (
      SELECT count(*)::text || ':' || COALESCE(bit_xor(hashtextextended(
       (gid,secondary,gpos,gc,pid,ppos,pc)::text,0)),0)::text AS revision
      FROM catalog
    ), visible AS MATERIALIZED (
      SELECT c.* FROM catalog c ${seek}
      ORDER BY c.secondary,c.gpos,c.gc,c.gid,c.ppos,c.pc,c.pid
      LIMIT ${take}
    )
    SELECT stamp.revision, CASE WHEN v.gid IS NOT NULL THEN json_build_object(
      'group',json_build_object('id',v.gid,'name',v.gname,'color',v.color,'emoji',v.emoji,'position',v.gpos,'isDefault',NOT v.secondary),
      'pipeline',CASE WHEN v.pid IS NOT NULL THEN json_build_object(
        'id',v.pid,'name',v.pname,'groupId',v.gid,'position',v.ppos,
        'dealCount',(SELECT count(*) FROM deal WHERE deleted_at IS NULL AND account_id=${accountId} AND pipeline_id=v.pid),
        'stageCount',(SELECT count(*) FROM pipeline_stage WHERE deleted_at IS NULL AND account_id=${accountId} AND pipeline_id=v.pid)
      ) END
    ) END AS entry
    FROM stamp LEFT JOIN visible v ON true
    ORDER BY v.secondary,v.gpos,v.gc,v.gid,v.ppos,v.pc,v.pid`,
    );
    return {
      revision: page[0]!.revision,
      rows: page.flatMap((r) => (r.entry ? [r.entry] : [])),
    };
  } catch (error) {
    throw mapPrismaError(error);
  }
}
