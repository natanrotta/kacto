import { Prisma } from "@generated/prisma/client";

/** The ids of a contact and of every one merged into it, on any level. */
export const contactPerson = (
  accountId: string,
  contactId: string,
): Prisma.Sql => Prisma.sql`(
  WITH RECURSIVE person AS (
    SELECT id FROM contact
    WHERE id = ${contactId} AND account_id = ${accountId}
    UNION
    SELECT c.id FROM contact c
    JOIN person ON c.merged_into_id = person.id
    WHERE c.account_id = ${accountId})
  SELECT id FROM person)`;

/** Leaves only the first of the rows of a chat's start, one per open deal of
 *  the contact. */
export const oncePerStart = Prisma.sql`NOT (e.type = 'chat.started' AND EXISTS (
  SELECT 1 FROM account_event o
  WHERE o.account_id = e.account_id AND o.contact_id = e.contact_id
    AND o.type = e.type AND o.batch_id = e.batch_id AND o.disposition IS DISTINCT FROM 'quarantined' AND o.id < e.id))`;
