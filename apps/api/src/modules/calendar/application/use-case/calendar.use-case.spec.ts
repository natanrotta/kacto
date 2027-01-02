import type { AppConfig } from "@shared/provider";
import { BadRequestError, ForbiddenError, GoneError } from "@shared/error";
import { CalendarUseCase } from "./calendar.use-case";
import type { CalendarRepository } from "../../domain/repository/calendar-repository.interface";
import { digest } from "../service/calendar-invite";

const actor = {
  accountId: "a",
  userId: "u",
  admin: false,
  contacts: false,
  pipeline: false,
};
const slot = { userId: "u", day: "2032-05-09", duration: 30, start: "10:00" };
const event = { ...slot, title: "Demo", status: "scheduled" as const };
function setup() {
  const save = vi.fn().mockResolvedValue({ event, contactBusy: false });
  const confirmInternal = vi.fn().mockResolvedValue(false);
  const send = vi.fn();
  const repo = {
    remove: vi.fn(),
    save,
    confirmInternal,
    list: vi.fn(),
    configure: vi.fn(),
  };
  return {
    service: new CalendarUseCase(
      repo as unknown as CalendarRepository,
      { send },
      { FRONTEND_URL: "http://localhost:4000" } as AppConfig,
    ),
    repo,
    send,
  };
}
describe("calendar permissions", () => {
  it("requires contact access before querying linked events", () => {
    const { service, repo } = setup();
    expect(() => service.list(actor, { contactId: "c1" })).toThrow(
      ForbiddenError,
    );
    expect(repo.list).not.toHaveBeenCalled();
    const reader = { ...actor, contacts: true };
    service.list(reader, { contactId: "c1" });
    expect(repo.list).toHaveBeenCalledWith(reader, { contactId: "c1" });
  });
  it("only deletes through a signed-in account member", async () => {
    const { service, repo } = setup();
    await expect(
      service.remove({ ...actor, userId: null, agentId: "agent" }, "e", 1),
    ).rejects.toThrow(ForbiddenError);
    expect(repo.remove).not.toHaveBeenCalled();
    expect(await service.remove(actor, "e", 1)).toEqual({ id: "e" });
    expect(repo.remove).toHaveBeenCalledWith(actor, "e", 1);
  });
  it("guards user, contact, deal and account defaults independently", async () => {
    const { service, repo } = setup();
    expect(() =>
      service.list(actor, { from: slot.day, to: slot.day, team: true }),
    ).toThrow(ForbiddenError);
    expect(() =>
      service.list(actor, { from: slot.day, to: slot.day, userIds: ["other"] }),
    ).toThrow(ForbiddenError);
    expect(() => service.check(actor, { ...slot, contactId: "other" })).toThrow(
      ForbiddenError,
    );
    await expect(
      service.save(actor, { ...event, dealId: "hidden" }),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      service.availability(actor, { ...slot, userId: "other" }),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      service.configure(actor, { scope: "account", hours: null }),
    ).rejects.toThrow(ForbiddenError);
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.configure).not.toHaveBeenCalled();
  });
  it("requires current versions on edits only and never opts in to email", async () => {
    const { service, repo, send } = setup();
    await expect(service.save(actor, event, "id")).rejects.toThrow(
      BadRequestError,
    );
    await expect(service.save(actor, { ...event, version: 1 })).rejects.toThrow(
      BadRequestError,
    );
    await expect(
      service.save(actor, { ...event, userId: null }),
    ).resolves.toMatchObject({ invitation: "none" });
    expect(repo.save).toHaveBeenCalledWith(
      actor,
      expect.anything(),
      undefined,
      undefined,
    );
    expect(send).not.toHaveBeenCalled();
  });
  it("checks the digest only, with one rejection for all unavailable links", async () => {
    const { service, repo } = setup();
    await expect(service.confirm("opaque")).rejects.toThrow(GoneError);
    expect(repo.confirmInternal).toHaveBeenCalledWith(digest("opaque"));
    repo.confirmInternal.mockResolvedValue(true);
    await expect(service.confirm("opaque")).resolves.toEqual({
      confirmed: true,
    });
  });
});
