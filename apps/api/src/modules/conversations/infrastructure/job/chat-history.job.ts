import type { JobWorkers } from "@core/provider/queue";
import { prisma } from "@core/database/prisma/prisma-client";

/** A private timeline event cannot be routed to a channel. Keep its original
 * timestamp on replay. The row is consumed only if the insert commits. */
export async function projectHistory() {
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
 WITH picked AS (
   SELECT p.id FROM chat_history_pending p
   JOIN chat c ON (c.id,c.device_id,c.account_id)=(p.chat_id,p.device_id,p.account_id)
   WHERE c.deleted_at IS NULL
   ORDER BY p.id FOR NO KEY UPDATE OF c,p SKIP LOCKED LIMIT 200
 ), pending AS (
   DELETE FROM chat_history_pending p USING picked q WHERE p.id=q.id
   RETURNING p.*
 ), saved AS (
   INSERT INTO message(account_id,device_id,chat_id,type,content_type,source,content,occurred_at)
    SELECT account_id,device_id,chat_id,'INTERNAL',kind,'dashboard',
       jsonb_build_object('event',change,'actorId',actor_id)::text,occurred_at FROM pending ORDER BY id
    RETURNING account_id,device_id,chat_id,id
 ), sent AS (
   SELECT live_event(account_id,'message.updated',device_id,chat_id,id) FROM saved
 )
 SELECT count(*)::int AS count FROM sent`;
  return row?.count ?? 0;
}

export async function startChatHistoryJobs(workers: JobWorkers) {
  await workers.work("chat-history", { concurrency: 1 }, async () => {
    for (let page = 0; page < 10; page++)
      if ((await projectHistory()) < 200) break;
  });
  await workers.schedule("chat-history", "* * * * *");
}
