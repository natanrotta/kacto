import type { JobWorkers } from "@core/provider/queue";
import { prisma } from "@core/database/prisma/prisma-client";

export async function closeSalesMonths() {
  let after = "";
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    const rows = await prisma.$queryRaw<
      { id: string }[]
    >`SELECT r.account_id id FROM crm_reporting r JOIN account a ON a.id=r.account_id
     WHERE a.deleted_at IS NULL AND r.account_id>${after} AND r.next_month<date_trunc('month',timezone(r.zone,clock_timestamp()))::date
     ORDER BY r.account_id LIMIT 50`;
    for (const { id } of rows) {
      await prisma.$queryRaw`SELECT crm_close_sales(${id})`;
      after = id;
    }
    if (rows.length < 50) break;
  }
}
export async function startSalesClosing(queue: JobWorkers) {
  await queue.work("sales-closing", { concurrency: 1 }, closeSalesMonths);
  await queue.schedule("sales-closing", "7 * * * *");
}
