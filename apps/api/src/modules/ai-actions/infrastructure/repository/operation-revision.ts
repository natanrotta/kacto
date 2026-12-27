import type { OperationConfig } from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import type { Prisma } from "@generated/prisma/client";
import { operationConfig } from "../../application/dto/operation.dto";

export async function currentOperation(
  accountId: string,
  tx: Prisma.TransactionClient = prisma,
  target?: number,
) {
  const row = await tx.operation_revision.findFirst({
    where: {
      account_id: accountId,
      ...(target !== undefined && { version: target }),
    },
    orderBy: { version: "desc" },
  });
  const config: OperationConfig = row
    ? operationConfig.parse({
        revision: row.version,
        mode: row.mode,
        rules: row.rules,
      })
    : { revision: 0, mode: "compare", rules: [] };
  return { config, managerTokenId: row?.manager_token_id ?? null };
}
