import { makeUser } from "@test/factories";
import { mockUserRepository } from "@test/mocks";
import { ErrorCodes } from "@shared/error/error-codes";
import type {
  AppConfig,
  ILoggerProvider,
  IMailProvider,
} from "@shared/provider";
import { SupportPinChallenge } from "./support-pin-challenge";

const config = { JWT_SECRET: "s".repeat(32) } as AppConfig;

function setup() {
  const users = mockUserRepository();
  const pins = {
    replace: vi.fn().mockResolvedValue(true),
    find: vi.fn(),
    consume: vi.fn().mockResolvedValue(true),
    discard: vi.fn(),
  };
  const mail = { send: vi.fn().mockResolvedValue(undefined) };
  const logger = { error: vi.fn() };
  const sut = new SupportPinChallenge(
    users,
    pins,
    mail as unknown as IMailProvider,
    config,
    logger as unknown as ILoggerProvider,
  );
  return { users, pins, mail, logger, sut };
}

const support = (overrides = {}) =>
  makeUser({
    email: "ana.gomes@kacto.digital",
    googleId: "google-1",
    isSupport: true,
    ...overrides,
  });

describe("SupportPinChallenge", () => {
  it("e-mails a six-digit PIN now and stores only its digest", async () => {
    const { pins, mail, sut } = setup();
    const user = support();

    const challenge = await sut.send(user);

    const sent = mail.send.mock.calls[0]![0];
    const pin = /\b(\d{6})\b/.exec(sent.text)![1]!;
    expect(sent.to).toBe(user.email);
    expect(sent.html).toContain(pin);
    const [stored, previous] = pins.replace.mock.calls[0]!;
    expect(previous).toBeUndefined();
    expect(stored).toMatchObject({
      userId: user.id,
      challengeId: challenge.challengeId,
    });
    expect(stored.pinHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(stored)).not.toContain(pin);
    expect(challenge).toEqual({
      challengeId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      maskedEmail: "a***@kacto.digital",
      expiresInSeconds: 300,
      resendAfterSeconds: 60,
    });
    // The digest a guess is compared with is the stored one.
    await sut.consume(challenge.challengeId, pin);
    expect(pins.consume).toHaveBeenCalledWith(
      challenge.challengeId,
      stored.pinHash,
    );
  });

  it("rotates the challenge on a resend", async () => {
    const { pins, sut } = setup();
    const next = await sut.send(support(), "previous-id");
    expect(pins.replace.mock.calls[0]![1]).toBe("previous-id");
    expect(next.challengeId).not.toBe("previous-id");
  });

  it("answers 429 inside the cooldown, without sending", async () => {
    const { pins, mail, sut } = setup();
    pins.replace.mockResolvedValue(false);
    await expect(sut.send(support())).rejects.toMatchObject({
      statusCode: 429,
      code: ErrorCodes.AUTH_EMAIL_VERIFICATION_RATE_LIMITED,
    });
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("discards the challenge when the e-mail cannot be sent", async () => {
    const { pins, mail, sut } = setup();
    mail.send.mockRejectedValue(new Error("provider down"));
    await expect(sut.send(support())).rejects.toMatchObject({
      statusCode: 503,
      code: ErrorCodes.MAIL_SEND_FAILED,
    });
    expect(pins.discard).toHaveBeenCalledWith(
      pins.replace.mock.calls[0]![0].challengeId,
    );
  });

  it("finds the holder of a live challenge", async () => {
    const { users, pins, sut } = setup();
    const user = support();
    await sut.send(user);
    pins.find.mockResolvedValue({
      userId: user.id,
      binding: pins.replace.mock.calls[0]![0].binding,
    });
    users.findById.mockResolvedValue(user);
    await expect(sut.findHolder("id")).resolves.toBe(user);
  });

  it.each([
    ["no challenge", () => null, support()],
    ["a user who lost the role", null, support({ isSupport: false })],
    ["a pending user", null, support({ status: "PENDING" })],
    ["an unlinked Google account", null, support({ googleId: null })],
    ["a changed e-mail", null, support({ email: "other@kacto.digital" })],
    ["a bumped token version", null, support({ tokenVersion: 1 })],
  ])("refuses %s", async (_name, missing, current) => {
    const { users, pins, sut } = setup();
    const original = support({ id: current.id });
    await sut.send(original);
    pins.find.mockResolvedValue(
      missing
        ? null
        : {
            userId: original.id,
            binding: pins.replace.mock.calls[0]![0].binding,
          },
    );
    users.findById.mockResolvedValue(current);
    await expect(sut.findHolder("id")).rejects.toMatchObject({
      statusCode: 400,
      code: ErrorCodes.AUTH_EMAIL_VERIFICATION_PIN_EXPIRED,
    });
  });

  it("tells an unchanged identity from a changed one", () => {
    const { sut } = setup();
    const user = support();
    expect(sut.hasSameIdentity(user, support({ id: user.id }))).toBe(true);
    expect(
      sut.hasSameIdentity(user, support({ id: user.id, googleId: "google-2" })),
    ).toBe(false);
  });
});
