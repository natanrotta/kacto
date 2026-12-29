import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { git } from "./release-candidate.mjs";

const root = "apps/api/prisma/migrations/";

// Don't permit arbitrary function calls inside otherwise additive defaults and indexes.
function knownExpressions(node) {
  if (!node || typeof node !== "object") return true;
  if (node.FuncCall) {
    const name = node.FuncCall.funcname.map((part) => part.String.sval).join(".");
    if (!/^(pg_catalog[.])?(now|gen_random_uuid|lower|upper|coalesce)$/.test(name)) return false;
  }
  return Object.values(node).every(knownExpressions);
}

// Parse PostgreSQL statements, including every subcommand of a multi-action ALTER.
// Everything outside the additive subset needs an explicitly reviewed release.
export async function checkAdditive(sql, name) {
  const { parse } = await import("libpg-query");
  const { stmts } = await parse(sql);
  for (const { stmt } of stmts) {
    if (!knownExpressions(stmt)) throw new Error(name + " contém uma função que exige revisão.");
    if (["TRANS_STMT_BEGIN", "TRANS_STMT_COMMIT"].includes(stmt.TransactionStmt?.kind)) continue;
    const setting = stmt.VariableSetStmt;
    if (setting?.is_local && ["lock_timeout", "statement_timeout"].includes(setting.name)) continue;
    if (stmt.CreateStmt || stmt.CreateEnumStmt || stmt.IndexStmt) continue;
    if (stmt.AlterEnumStmt && !("oldVal" in stmt.AlterEnumStmt)) continue;
    if (
      stmt.AlterTableStmt?.objtype === "OBJECT_TABLE" &&
      stmt.AlterTableStmt.cmds.every(({ AlterTableCmd: cmd }) => {
        if (cmd.subtype === "AT_AddConstraint") return true;
        if (cmd.subtype !== "AT_AddColumn") return false;
        const constraints = cmd.def.ColumnDef.constraints ?? [];
        return (
          !constraints.some(({ Constraint: c }) => c.contype === "CONSTR_NOTNULL") ||
          constraints.some(({ Constraint: c }) => c.contype === "CONSTR_DEFAULT")
        );
      })
    )
      continue;
    throw new Error(name + " exige revisão. Use uma migration aditiva ou siga DEPLOY.md.");
  }
}

function migrations(ref) {
  return git("ls-tree", "-r", "--name-only", ref, "--", root)
    .split("\n")
    .filter((path) => path.endsWith("/migration.sql"))
    .map((path) => {
      const name = path.slice(root.length, -"/migration.sql".length);
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error("Nome de migration inválido.");
      return name;
    });
}

export async function migrationPlan(base, sha) {
  const previous = migrations(base);
  const names = migrations(sha);
  if (
    !previous.length ||
    previous.some((name, i) => name !== names[i]) ||
    git("diff", "--name-only", "--diff-filter=a", base, sha, "--", root)
  )
    throw new Error("A sequência de migrations publicada foi alterada.");
  const history = [];
  for (const name of names) {
    const sql = execFileSync("git", ["show", sha + ":" + root + name + "/migration.sql"]);
    if (history.length >= previous.length) await checkAdditive(sql.toString(), name);
    history.push(name + "|" + createHash("sha256").update(sql).digest("hex"));
  }
  return { history, minimum: previous.length };
}

export const historySQL = `SELECT migration_name, CASE WHEN finished_at IS NULL THEN 'failed' ELSE checksum END
FROM public._prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name COLLATE "C";`;

export function checkHistory(plan, out, complete = false) {
  const rows = out.trim().split("\n");
  if (
    rows.length < (complete ? plan.history.length : plan.minimum) ||
    rows.some((row, i) => row !== plan.history[i])
  )
    throw new Error("Histórico do Prisma incompleto, divergente ou com falhas. Deploy bloqueado.");
  return rows.length;
}
