import type { Request, Response } from "express";
import { container } from "tsyringe";
import { SiteLeadController } from "./site-lead.controller";
import { JoinWaitlistUseCase } from "../../application/use-case/join-waitlist.use-case";

describe("SiteLeadController", () => {
  afterEach(() => vi.restoreAllMocks());
  it("returns the same empty success envelope without exposing PII", async () => {
    const lead = {
      name: "Ana Gomes",
      email: "ana@example.org",
      phone: "+5511988881234",
      source: "cta",
    } as const;
    const addOnce = vi.fn();
    vi.spyOn(container, "resolve").mockReturnValue(
      new JoinWaitlistUseCase({ addOnce }),
    );
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await new SiteLeadController().create(
      { body: lead } as Request,
      res as unknown as Response,
    );
    expect(addOnce).toHaveBeenCalledWith(lead);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ ok: true, data: null });
  });
});
