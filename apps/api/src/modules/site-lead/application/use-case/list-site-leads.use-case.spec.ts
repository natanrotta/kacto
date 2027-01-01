import type { ILoggerProvider } from "@shared/provider";
import { ListSiteLeadsUseCase } from "./list-site-leads.use-case";

const page = {
  data: [
    {
      id: "l1",
      name: "Ana Gomes",
      email: "ana@example.org",
      phone: "+5511988881234",
      source: "hero" as const,
      utm: null,
      createdAt: "2027-01-01T00:00:00.000Z",
    },
  ],
  meta: { page: 2, limit: 20, total: 21, totalPages: 2 },
};

describe("ListSiteLeadsUseCase", () => {
  it("returns the page and records who read it, without personal data", async () => {
    const list = vi.fn().mockResolvedValue(page);
    const info = vi.fn();
    const sut = new ListSiteLeadsUseCase({ list }, {
      info,
    } as unknown as ILoggerProvider);
    const query = { page: 2, limit: 20, search: "ana@example.org" };

    await expect(sut.execute("admin-1", query)).resolves.toBe(page);

    expect(list).toHaveBeenCalledWith(query);
    expect(info).toHaveBeenCalledWith(
      { actorId: "admin-1", page: 2, searched: true, returned: 1 },
      "Support admin read the site waitlist",
    );
    expect(JSON.stringify(info.mock.calls)).not.toMatch(/ana|example|5511/);
  });

  it("does not record a read that failed", async () => {
    const info = vi.fn();
    const sut = new ListSiteLeadsUseCase(
      { list: vi.fn().mockRejectedValue(new Error("offline")) },
      { info } as unknown as ILoggerProvider,
    );
    await expect(
      sut.execute("admin-1", { page: 1, limit: 20 }),
    ).rejects.toThrow("offline");
    expect(info).not.toHaveBeenCalled();
  });
});
