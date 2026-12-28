/** The last 30 calendar days, oldest first. A missing module is unavailable
 *  to this seat. Zero means the module is visible and has no activity. */
export interface HomeOverviewDTO {
  days: string[];
  messages?: { received: number; sent: number }[];
  contacts?: { total: number; created: number[] };
  pipeline?: {
    open: number;
    won: { count: number; valueCents: number | null }[];
  };
  /** By send date. The open rate uses deliveries, like campaign reports. */
  email?: { sent: number; delivered: number; opened: number }[];
  devices?: { connected: number; total: number };
  approvedTemplates?: number;
}
