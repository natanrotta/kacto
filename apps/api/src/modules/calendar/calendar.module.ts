import type { DependencyContainer } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { CalendarRepository } from "./domain/repository/calendar-repository.interface";
import { PrismaCalendarRepository } from "./infrastructure/repository/prisma-calendar.repository";
export function registerCalendarModule(container: DependencyContainer) {
  container.registerSingleton<CalendarRepository>(
    DI_TOKENS.CalendarRepository,
    PrismaCalendarRepository,
  );
}
