import { inTransaction } from "@core/database/transaction";
import { ConflictError } from "@shared/error";
import type { TimelineScope } from "@modules/pipeline/domain/repository/deals-repository.interface";
export async function timeline({
  accountId,
  userId,
  channels,
  dealId,
  chatId,
  linked,
}: TimelineScope) {
  return inTransaction(async (tx) => {
    const [chat] = await tx.$queryRaw<
      { device_id: string }[]
    >`SELECT c.device_id FROM deal d
   JOIN chat c ON c.contact_id=d.contact_id AND c.account_id=d.account_id
   JOIN device dev ON dev.id=c.device_id AND dev.account_id=c.account_id
   WHERE d.id=${dealId} AND d.account_id=${accountId} AND d.deleted_at IS NULL
    AND c.id=${chatId} AND c.type::text=ANY(${channels}::text[]) AND c.deleted_at IS NULL AND NOT c.is_group AND NOT dev.is_notifier AND dev.deleted_at IS NULL
    FOR SHARE OF d,c,dev`;
    if (!chat) return null;
    if (linked === true)
      await tx.$executeRaw`INSERT INTO deal_timeline(account_id,deal_id,chat_id,device_id,linked_by)
     VALUES(${accountId},${dealId},${chatId},${chat.device_id},${userId}) ON CONFLICT DO NOTHING`;
    if (linked === false)
      await tx.$executeRaw`DELETE FROM deal_timeline WHERE account_id=${accountId} AND deal_id=${dealId} AND chat_id=${chatId}`;
    const [link] = await tx.$queryRaw<
      { chat_id: string }[]
    >`SELECT chat_id FROM deal_timeline WHERE account_id=${accountId} AND deal_id=${dealId}`;
    if (linked && link?.chat_id !== chatId)
      throw new ConflictError("Deal already linked to another chat");
    return link?.chat_id === chatId;
  });
}
