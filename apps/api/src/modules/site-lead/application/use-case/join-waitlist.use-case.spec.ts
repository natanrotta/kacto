import { JoinWaitlistUseCase } from "./join-waitlist.use-case";

const lead = {
  name: "Ana Gomes",
  email: "ana@example.org",
  phone: "+5511988881234",
  source: "header",
} as const;

describe("JoinWaitlistUseCase", () => {
  it("keeps the honeypot out of storage", async () => {
    const addOnce = vi.fn();
    const join = new JoinWaitlistUseCase({ addOnce });
    await join.execute({ ...lead, website: "spam" });
    expect(addOnce).not.toHaveBeenCalled();
    await join.execute({ ...lead, website: "" });
    expect(addOnce).toHaveBeenCalledWith(lead);
  });
  it("does not confirm a failed write", async () => {
    const addOnce = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(
      new JoinWaitlistUseCase({ addOnce }).execute(lead),
    ).rejects.toThrow("offline");
  });
});
