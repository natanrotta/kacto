// Test-only entrypoint. Deliver the synthetic users' real auth codes to the
// runner's private directory, without printing codes or sending external mail.
import "reflect-metadata";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { container, DI_TOKENS } from "@core/container";
import type { IMailProvider } from "@shared/provider";

import { assertE2EDatabase } from "../prisma/e2e-guard";

const inbox = process.env["E2E_MAIL_DIR"];
assertE2EDatabase(process.env);
if (!inbox || !process.env["API_PORT"])
  throw new Error("Missing E2E mailbox or port");
const mailDir = inbox;
container.registerInstance<IMailProvider>(DI_TOKENS.MailProvider, {
  async send({ to, text }) {
    const code = /(?: · |: )([0-9]{6})$/m.exec(text)?.[1];
    const calendar = /\/calendar\/confirm#([A-Za-z0-9_-]{43})\b/.exec(
      text,
    )?.[1];
    if (calendar && /^e2e\+[a-z0-9-]+@example\.com$/.test(to)) {
      writeFileSync(join(mailDir, to + ".calendar"), calendar, { mode: 0o600 });
    }
    const invitation = /#invite=([A-Za-z0-9_-]{43})$/.exec(text)?.[1];
    if (invitation && /^e2e\+login-[a-z0-9-]+@example\.com$/.test(to)) {
      writeFileSync(join(mailDir, to + ".invite"), invitation, { mode: 0o600 });
    }
    if (code && /^(?:demo|e2e\+[a-z0-9-]+)@example\.com$/.test(to)) {
      writeFileSync(join(mailDir, to), code, { mode: 0o600 });
    }
  },
});
void import("../src/main.js");
