import "reflect-metadata";
import { prisma } from "@core/database/prisma/prisma-client";
import { simulateChat } from "@modules/public-api/infrastructure/provider/local-simulator";

const [, , chatId, ...words] = process.argv;
if (!chatId || !words.length)
  throw new Error("Usage: tsx src/simulate-chat.ts <chatId> <text>");
simulateChat({ chatId, text: words.join(" ") })
  .then((result) => process.stdout.write(JSON.stringify(result) + "\n"))
  .finally(() => prisma.$disconnect());
