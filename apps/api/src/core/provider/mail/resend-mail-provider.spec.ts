import { ResendMailProvider } from "./resend-mail-provider";
import { env } from "@core/config";
import type { ILoggerProvider, SendMailInput } from "@shared/provider";

const sendMock = vi.fn();
const clientMock = vi.fn();

vi.mock("@core/config", () => ({
  env: {
    NODE_ENV: "test",
    RESEND_API_KEY: "re_test",
    MILLIONSEND_API_URL: "https://api.millionsend.com/",
    MAIL_FROM: "no-reply@example.com",
    MAIL_DEV_REDIRECT_TO: "",
  },
}));

vi.mock("resend", () => ({
  Resend: class {
    constructor(key: string, options?: { baseUrl: string }) {
      clientMock(key, options);
    }
    emails = { send: sendMock };
  },
}));

const mutableEnv = env as unknown as {
  NODE_ENV: string;
  MAIL_DEV_REDIRECT_TO: string;
  MILLIONSEND_MAIL_API_KEY: string;
};

function makeLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as ILoggerProvider & {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
}

const input: SendMailInput = {
  to: "user@example.com",
  subject: "Olá",
  html: "<p>hi</p>",
  text: "hi",
};

describe("ResendMailProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mutableEnv.NODE_ENV = "test";
    mutableEnv.MILLIONSEND_MAIL_API_KEY = "";
    mutableEnv.MAIL_DEV_REDIRECT_TO = "";
  });

  it.each([
    ["contato", "contato"],
    ["suporte", "suporte"],
    [undefined, "suporte"],
  ] as const)(
    "routes %s with the platform key and keeps the retry key",
    async (sender, address) => {
      mutableEnv.MILLIONSEND_MAIL_API_KEY = "platform-test";
      sendMock.mockResolvedValue({ data: { id: "ok" }, error: null });
      const provider = new ResendMailProvider(makeLogger());
      await expect(
        provider.submit({ ...input, sender }, "mail-1"),
      ).resolves.toBe("ok");
      expect(clientMock).toHaveBeenCalledWith("platform-test", {
        baseUrl: "https://api.millionsend.com",
      });
      expect(sendMock).toHaveBeenCalledWith(
        expect.objectContaining({
          from: `Kacto CRM <${address}@kacto.digital>`,
          text: input.text,
          html: input.html,
        }),
        { idempotencyKey: "mail-1" },
      );
    },
  );

  it("does not retry a MillionSend failure with the legacy transport", async () => {
    mutableEnv.MILLIONSEND_MAIL_API_KEY = "platform-test";
    sendMock.mockRejectedValueOnce(new Error("upstream"));
    await expect(
      new ResendMailProvider(makeLogger()).send(input),
    ).rejects.toMatchObject({ details: { failure: "uncertain" } });
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(clientMock).toHaveBeenCalledTimes(1);
  });

  it("throws at construction when RESEND_API_KEY is missing", () => {
    const original = (env as { RESEND_API_KEY?: string }).RESEND_API_KEY;
    (env as { RESEND_API_KEY?: string }).RESEND_API_KEY = "";
    expect(() => new ResendMailProvider(makeLogger())).toThrow(
      /RESEND_API_KEY/,
    );
    (env as { RESEND_API_KEY?: string }).RESEND_API_KEY = original;
  });

  it("sends the email through Resend and logs success", async () => {
    sendMock.mockResolvedValue({ data: { id: "msg-1" }, error: null });
    const logger = makeLogger();

    await new ResendMailProvider(logger).send(input);

    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "no-reply@example.com",
        to: "user@example.com",
        subject: "Olá",
      }),
    );
    expect(logger.info).toHaveBeenCalled();
  });

  it("reroutes to the dev redirect address and warns when configured outside production", async () => {
    mutableEnv.MAIL_DEV_REDIRECT_TO = "dev@example.com";
    sendMock.mockResolvedValue({ data: { id: "msg-1" }, error: null });
    const logger = makeLogger();

    await new ResendMailProvider(logger).send(input);

    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "dev@example.com",
        subject: "[DEV → user@example.com] Olá",
      }),
    );
    expect(logger.warn).toHaveBeenCalled();
  });

  it("returns the provider receipt and passes a stable retry key", async () => {
    sendMock.mockResolvedValue({ data: { id: "receipt" }, error: null });
    const provider = new ResendMailProvider(makeLogger());
    await expect(provider.submit(input, "pilot-1")).resolves.toBe("receipt");
    expect(sendMock).toHaveBeenCalledWith(expect.any(Object), {
      idempotencyKey: "pilot-1",
    });
  });

  it("rejects an acknowledgement with no receipt", async () => {
    sendMock.mockResolvedValue({ data: null, error: null });
    await expect(
      new ResendMailProvider(makeLogger()).send(input),
    ).rejects.toThrow("Failed to send email");
  });

  it.each([
    [422, "permanent"],
    [429, "transient"],
    [408, "uncertain"],
    [503, "uncertain"],
  ])(
    "classifies status %s without copying upstream content",
    async (statusCode, failure) => {
      sendMock.mockResolvedValue({
        data: null,
        error: { statusCode, message: "private" },
      });
      await expect(
        new ResendMailProvider(makeLogger()).submit(input, "k"),
      ).rejects.toMatchObject({ details: { failure } });
    },
  );

  it("logs and throws when Resend returns an error", async () => {
    sendMock.mockResolvedValue({ data: null, error: { message: "rejected" } });
    const logger = makeLogger();

    await expect(new ResendMailProvider(logger).send(input)).rejects.toThrow(
      /^Failed to send email$/,
    );
    expect(logger.error).toHaveBeenCalled();
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain("rejected");
  });
});
