import type { WorkCapacity } from "@shared/provider/work-capacity";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  IConversationsRepository,
  ReportScope,
  ReportPeriod,
  ResponseTimeQuery,
  ResponseTimeStats,
} from "@modules/conversations/domain/repository/conversations-repository.interface";
import type { IDevicesRepository } from "@modules/devices/domain/repository/devices-repository.interface";
import { type ReportDevice, reportDevices } from "./report-devices";

export interface ResponseTimeReportInput extends ReportPeriod {
  assignee?: ResponseTimeQuery["assignee"];
  compare?: ReportPeriod | undefined;
  types?: ReportScope["types"];
  deviceId?: string | undefined;
  cursor?: string | undefined;
  targetSeconds?: number | undefined;
}

export interface ResponseTimeReport extends ResponsePeriod {
  nextCursor?: string;
  comparison?: ResponsePeriod & { delta: ResponseTimeStats };
}
interface ResponsePeriod {
  from: string;
  to: string;
  total: ResponseTimeStats;
  targetSeconds: number | null;
  /** Only the devices where somebody wrote in the period. */
  devices: (ReportDevice & ResponseTimeStats)[];
}

const rounded = (stats: ResponseTimeStats): ResponseTimeStats => ({
  ...stats,
  p90Seconds: stats.p90Seconds === null ? null : Math.round(stats.p90Seconds),
  averageSeconds:
    stats.averageSeconds === null ? null : Math.round(stats.averageSeconds),
  medianSeconds:
    stats.medianSeconds === null ? null : Math.round(stats.medianSeconds),
});

/** How long people waited for the first answer, in the account and in each
 *  device. The rules of a wait are the repository's (`responseTimes`). */
@injectable()
export class GetResponseTimeReportUseCase {
  constructor(
    @inject(DI_TOKENS.WorkCapacity) private readonly capacity: WorkCapacity,
    @inject(DI_TOKENS.DevicesRepository)
    private readonly devices: IDevicesRepository,
    @inject(DI_TOKENS.ConversationsRepository)
    private readonly conversations: IConversationsRepository,
  ) {}

  async execute(
    accountId: string,
    input: ResponseTimeReportInput,
  ): Promise<ResponseTimeReport> {
    return this.capacity.run(accountId, "reports", () =>
      this.perform(accountId, input),
    );
  }

  private async perform(
    accountId: string,
    {
      from,
      to,
      deviceId,
      targetSeconds,
      cursor,
      types,
      assignee,
      compare,
    }: ResponseTimeReportInput,
  ): Promise<ResponseTimeReport> {
    const { items: devices, nextCursor } = await reportDevices(
      this.devices,
      accountId,
      deviceId,
      types,
      cursor,
    );
    const read = async ({
      from,
      to,
    }: ReportPeriod): Promise<ResponsePeriod> => {
      const { total, byDevice } = await this.conversations.responseTimes(
        accountId,
        {
          from,
          to,
          deviceId,
          targetSeconds,
          types,
          assignee,
          detailIds: devices.map((d) => d.deviceId),
        },
      );
      return {
        from: from.toISOString(),
        to: to.toISOString(),
        targetSeconds: targetSeconds ?? null,
        total: rounded(total),
        devices: byDevice.flatMap(({ deviceId: id, ...stats }) => {
          const device = devices.find((one) => one.deviceId === id);
          // Deleted since the query: its numbers stay in the total.
          return device ? [{ ...device, ...rounded(stats) }] : [];
        }),
      };
    };
    const current = {
      ...(await read({ from, to })),
      ...(nextCursor && { nextCursor }),
    };
    if (!compare) return current;
    const previous = await read(compare);
    const a = current.total,
      b = previous.total;
    const diff = (v: number | null, base: number | null) =>
      v === null || base === null ? null : v - base;
    return {
      ...current,
      comparison: {
        ...previous,
        delta: {
          answered: a.answered - b.answered,
          waiting: a.waiting - b.waiting,
          withinTarget: diff(a.withinTarget, b.withinTarget),
          medianSeconds: diff(a.medianSeconds, b.medianSeconds),
          averageSeconds: diff(a.averageSeconds, b.averageSeconds),
          p90Seconds: diff(a.p90Seconds, b.p90Seconds),
        },
      },
    };
  }
}
