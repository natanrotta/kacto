import { makeUser } from "@test/factories";
import type { SupportPinChallenge } from "../service/support-pin-challenge";
import { ResendSupportPinUseCase } from "./resend-support-pin.use-case";

describe("ResendSupportPinUseCase", () => {
  it("rotates the challenge of its holder", async () => {
    const user = makeUser({ isSupport: true });
    const challenges = {
      findHolder: vi.fn().mockResolvedValue(user),
      send: vi.fn().mockResolvedValue({ challengeId: "next" }),
    };
    const sut = new ResendSupportPinUseCase(
      challenges as unknown as SupportPinChallenge,
    );
    await expect(sut.execute({ challengeId: "c1" })).resolves.toEqual({
      challengeId: "next",
    });
    expect(challenges.send).toHaveBeenCalledWith(user, "c1");
  });

  it("sends nothing for a challenge with no holder", async () => {
    const challenges = {
      findHolder: vi.fn().mockRejectedValue(new Error("expired")),
      send: vi.fn(),
    };
    const sut = new ResendSupportPinUseCase(
      challenges as unknown as SupportPinChallenge,
    );
    await expect(sut.execute({ challengeId: "c1" })).rejects.toThrow("expired");
    expect(challenges.send).not.toHaveBeenCalled();
  });
});
